"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { requireUser, isLegal } from "@/lib/session";
import { audit } from "@/lib/audit";

const blank = (v: unknown) => (v === "" ? undefined : v);
const schema = z.object({
  firm_name: z.string().min(1, "事務所名は必須です").max(200),
  lawyer_name: z.string().min(1, "弁護士氏名は必須です").max(100),
  address: z.preprocess(blank, z.string().max(300).optional()),
  phone: z.preprocess(blank, z.string().max(50).optional()),
  email: z.preprocess(blank, z.string().email("メールアドレスの形式が正しくありません").optional()),
  notes: z.preprocess(blank, z.string().max(1000).optional()),
  user_id: z.preprocess(blank, z.string().uuid().optional()),
});

export async function saveLawyer(id: string | null, formData: FormData) {
  const { supabase, user, profile } = await requireUser();
  if (!isLegal(profile.role)) throw new Error("顧問弁護士の登録は法務・管理者のみです");
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) throw new Error(parsed.error.issues[0].message);
  const v = { address: null, phone: null, email: null, notes: null, user_id: null, ...parsed.data };
  const q = id ? supabase.from("advisory_lawyers").update(v).eq("id", id) : supabase.from("advisory_lawyers").insert(v);
  const { error } = await q;
  if (error) throw new Error(error.code === "23505" ? "そのログインアカウントは別の弁護士に紐づいています" : "保存に失敗しました");
  await audit({ action: id ? "lawyer.update" : "lawyer.create", targetType: "lawyer", targetId: id ?? undefined, actorId: user.id });
  revalidatePath("/lawyers");
}

export async function setLawyerActive(id: string, active: boolean) {
  const { supabase, user, profile } = await requireUser();
  if (!isLegal(profile.role)) throw new Error("法務・管理者のみ可能です");
  await supabase.from("advisory_lawyers").update({ active }).eq("id", id);
  await audit({ action: "lawyer.active", targetType: "lawyer", targetId: id, actorId: user.id, detail: { active } });
  revalidatePath("/lawyers");
}
