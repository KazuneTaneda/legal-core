"use server";
import { randomBytes, createHash } from "crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { audit } from "@/lib/audit";

export type KeyResult = { ok: true; key: string } | { ok: false; error: string } | null;

export async function createApiClient(_prev: KeyResult, formData: FormData): Promise<KeyResult> {
  const { user, profile } = await requireUser();
  if (profile.role !== "admin") return { ok: false, error: "管理者のみ実行できます" };
  const name = z.string().min(1).max(100).safeParse(formData.get("name"));
  if (!name.success) return { ok: false, error: "利用システム名を入力してください" };
  const scopes = formData.getAll("scopes").map(String).filter((s) => ["contracts:read", "contracts:write"].includes(s));
  if (!scopes.length) return { ok: false, error: "スコープを選択してください" };
  const key = "lc_" + randomBytes(24).toString("hex");
  const key_hash = createHash("sha256").update(key).digest("hex");
  const { error } = await createAdminClient().from("api_clients").insert({ name: name.data, key_hash, scopes });
  if (error) return { ok: false, error: "作成に失敗しました" };
  await audit({ action: "apiclient.create", actorId: user.id, detail: { name: name.data, scopes } });
  revalidatePath("/admin/api-clients");
  return { ok: true, key }; // キーは一度だけ画面に表示(DBにはハッシュのみ。URLにも載せない)
}

export async function deactivateApiClient(id: string) {
  const { user, profile } = await requireUser();
  if (profile.role !== "admin") throw new Error("管理者のみ実行できます");
  await createAdminClient().from("api_clients").update({ active: false }).eq("id", id);
  await audit({ action: "apiclient.deactivate", actorId: user.id, targetId: id });
  revalidatePath("/admin/api-clients");
}
