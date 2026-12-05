"use server";
import { z } from "zod";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/session";
import { audit } from "@/lib/audit";
import { summarizeConsultation } from "@/lib/review";

export async function createConsultation(formData: FormData) {
  const { supabase, user, profile } = await requireUser();
  const title = z.string().min(1).max(200).parse(formData.get("title"));
  const body = z.string().min(1).parse(formData.get("body"));
  const contract_id = String(formData.get("contract_id") ?? "") || null;
  const advisory_lawyer_id = String(formData.get("advisory_lawyer_id") ?? "") || null;
  const { data, error } = await supabase.from("consultations").insert({
    title, body, contract_id, advisory_lawyer_id, department_id: profile.department_id, created_by: user.id,
  }).select("id").single();
  if (error || !data) throw new Error("相談の作成に失敗しました");
  await supabase.from("consultation_entries").insert({ consultation_id: data.id, kind: "question", body, created_by: user.id });
  await audit({ action: "consultation.create", targetType: "consultation", targetId: data.id, actorId: user.id });
  redirect(`/consultations/${data.id}`);
}

export async function addEntry(id: string, formData: FormData) {
  const { supabase, user } = await requireUser();
  const kind = z.enum(["lawyer_answer", "action", "note", "question"]).parse(formData.get("kind"));
  const body = z.string().min(1).parse(formData.get("body"));
  const lawyer_name = String(formData.get("lawyer_name") ?? "") || null;
  const { error } = await supabase.from("consultation_entries").insert({ consultation_id: id, kind, body, lawyer_name, created_by: user.id });
  if (error) throw new Error("記録に失敗しました(権限がない可能性があります)");
  if (kind === "lawyer_answer") await supabase.from("consultations").update({ status: "answered" }).eq("id", id);
  await audit({ action: "consultation.entry", targetType: "consultation", targetId: id, actorId: user.id, detail: { kind } });
  revalidatePath(`/consultations/${id}`);
}

export async function setConsultationStatus(id: string, status: "open" | "answered" | "closed") {
  const { supabase, user } = await requireUser();
  await supabase.from("consultations").update({ status }).eq("id", id);
  await audit({ action: "consultation.status", targetType: "consultation", targetId: id, actorId: user.id, detail: { status } });
  revalidatePath(`/consultations/${id}`);
}

export async function aiSummarize(id: string) {
  const { supabase, user } = await requireUser();
  const { data: c } = await supabase.from("consultations").select("title, body").eq("id", id).single();
  if (!c) throw new Error("相談が見つかりません");
  const summary = await summarizeConsultation(c.title, c.body);
  await supabase.from("consultations").update({ ai_summary: summary }).eq("id", id);
  await audit({ action: "consultation.ai_summary", targetType: "consultation", targetId: id, actorId: user.id });
  revalidatePath(`/consultations/${id}`);
}
