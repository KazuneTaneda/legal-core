"use server";
import { z } from "zod";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireUser, isLegal } from "@/lib/session";
import { audit } from "@/lib/audit";
import { saveMinuteFile } from "@/lib/files";

const opt = (v: FormDataEntryValue | null) => (String(v ?? "").trim() || null);

async function requireLegal() {
  const ctx = await requireUser();
  if (!isLegal(ctx.profile.role)) throw new Error("議事録は法務・管理者のみ操作できます");
  return ctx;
}

async function attach(supabase: Awaited<ReturnType<typeof requireUser>>["supabase"], userId: string, minuteId: string, formData: FormData) {
  for (const f of formData.getAll("files")) {
    if (f instanceof File && f.size > 0) {
      await saveMinuteFile(supabase, userId, minuteId, { name: f.name, type: f.type, bytes: Buffer.from(await f.arrayBuffer()) });
    }
  }
}

const fields = (fd: FormData) => ({
  held_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "開催日の形式が正しくありません").parse(fd.get("held_on")),
  title: z.string().min(1, "件名は必須です").max(200).parse(fd.get("title")),
  body: opt(fd.get("body")),
  advisory_lawyer_id: opt(fd.get("advisory_lawyer_id")),
  consultation_id: opt(fd.get("consultation_id")),
});

export async function createMinute(formData: FormData) {
  const { supabase, user } = await requireLegal();
  const { data, error } = await supabase.from("meeting_minutes").insert({ ...fields(formData), created_by: user.id }).select("id").single();
  if (error || !data) throw new Error("議事録の登録に失敗しました");
  await attach(supabase, user.id, data.id, formData);
  await audit({ action: "minutes.create", targetType: "minutes", targetId: data.id, actorId: user.id });
  redirect(`/minutes/${data.id}`);
}

export async function updateMinute(id: string, formData: FormData) {
  const { supabase, user } = await requireLegal();
  const { error } = await supabase.from("meeting_minutes").update(fields(formData)).eq("id", id);
  if (error) throw new Error("更新に失敗しました");
  await attach(supabase, user.id, id, formData);
  await audit({ action: "minutes.update", targetType: "minutes", targetId: id, actorId: user.id });
  revalidatePath(`/minutes/${id}`);
}
