"use server";
import { randomInt } from "crypto";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { audit } from "@/lib/audit";

export type PwResult = { ok: true; email: string; password: string } | { ok: false; error: string } | null;

const ROLE = z.enum(["admin", "legal", "manager", "member", "lawyer"]);

async function requireAdmin() {
  const { user, profile } = await requireUser();
  if (profile.role !== "admin") throw new Error("管理者のみ実行できます");
  return { user };
}

/** 紛らわしい文字(0/O, 1/l/I)を除いた16文字の一時パスワード */
function tempPassword() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  return Array.from({ length: 16 }, () => chars[randomInt(chars.length)]).join("");
}

export async function inviteMember(_prev: PwResult, formData: FormData): Promise<PwResult> {
  const { user } = await requireAdmin();
  const parsed = z.object({
    email: z.string().email("メールアドレスの形式が正しくありません").max(200),
    name: z.string().min(1, "氏名は必須です").max(100),
    role: ROLE,
    department_id: z.preprocess((v) => (v === "" ? undefined : v), z.string().uuid().optional()),
  }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const { email, name, role, department_id } = parsed.data;

  const admin = createAdminClient();
  const password = tempPassword();
  // app_metadata.invited は本人が改ざんできない。これが true のときだけ有効なアカウントになる(DBのトリガー)
  const { data, error } = await admin.auth.admin.createUser({
    email: email.toLowerCase(), password, email_confirm: true,
    user_metadata: { name, must_change_password: true }, app_metadata: role === "lawyer" ? { invited: "true", role: "lawyer" } : { invited: "true" },
  });
  if (error || !data.user) {
    return { ok: false, error: /already|registered|exists/i.test(error?.message ?? "") ? "このメールアドレスは既に登録されています" : "招待に失敗しました" };
  }
  // 管理者が招待した人は有効にする(Authの作成時にトリガーがapp_metadataを読めず、無効になることがあるため明示する)
  const { error: pErr } = await admin.from("profiles").update({ role, department_id: department_id ?? null, display_name: name, active: true }).eq("id", data.user.id);
  if (pErr) return { ok: false, error: "アカウントは作成されましたが、役割の設定に失敗しました。メンバー一覧で設定してください" };
  await audit({ action: "member.invite", targetType: "user", targetId: data.user.id, actorId: user.id, detail: { role } });
  revalidatePath("/admin/members");
  return { ok: true, email: email.toLowerCase(), password };
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export async function resetMemberPassword(id: string, _prev: PwResult): Promise<PwResult> {
  const { user } = await requireAdmin();
  const admin = createAdminClient();
  const { data: u } = await admin.auth.admin.getUserById(id);
  if (!u.user?.email) return { ok: false, error: "ユーザーが見つかりません" };
  const password = tempPassword();
  const { error } = await admin.auth.admin.updateUserById(id, {
    password, user_metadata: { ...u.user.user_metadata, must_change_password: true },
  });
  if (error) return { ok: false, error: "リセットに失敗しました" };
  await audit({ action: "member.password_reset", targetType: "user", targetId: id, actorId: user.id });
  return { ok: true, email: u.user.email, password };
}

export async function updateMember(id: string, formData: FormData) {
  const { user } = await requireAdmin();
  const role = ROLE.parse(formData.get("role"));
  const dep = String(formData.get("department_id") ?? "");
  const active = formData.get("active") === "on";
  // 自分自身の降格・無効化は禁止(管理者がいなくなるのを防ぐ)
  if (id === user.id && (role !== "admin" || !active)) throw new Error("自分自身の管理者権限の解除・無効化はできません");
  const admin = createAdminClient();
  const { error } = await admin.from("profiles").update({ role, department_id: dep || null, active }).eq("id", id);
  if (error) throw new Error("更新に失敗しました");
  // 無効化したら、ログイン自体もできないようにする
  // app_metadata.role は本人が改ざんできない。弁護士のページ制限(ミドルウェア)の判定に使う
  const { data: target } = await admin.auth.admin.getUserById(id);
  const appMeta = { ...(target.user?.app_metadata ?? {}) } as Record<string, unknown>;
  if (role === "lawyer") appMeta.role = "lawyer"; else delete appMeta.role;
  await admin.auth.admin.updateUserById(id, { ban_duration: active ? "none" : "876000h", app_metadata: appMeta });
  await audit({ action: "member.update", targetType: "user", targetId: id, actorId: user.id, detail: { role, active } });
  revalidatePath("/admin/members");
}

export async function addDepartment(formData: FormData) {
  const { user } = await requireAdmin();
  const name = z.string().min(1).max(100).parse(formData.get("name"));
  const { error } = await createAdminClient().from("departments").insert({ name });
  if (error) throw new Error("追加に失敗しました(同じ名前が既にあります)");
  await audit({ action: "department.create", actorId: user.id, detail: { name } });
  revalidatePath("/admin/members");
}
