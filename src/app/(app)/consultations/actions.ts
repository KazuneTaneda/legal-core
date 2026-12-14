"use server";
import { z } from "zod";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/session";
import { sendMail, mailConfigured } from "@/lib/mail";
import { createAdminClient } from "@/lib/supabase/admin";
import { audit } from "@/lib/audit";
import { summarizeConsultation, generateLawyerRequest } from "@/lib/review";
import { saveConsultationFile, downloadFile } from "@/lib/files";
import { loadFileText } from "@/lib/filetext";
import { extractText } from "@/lib/extract";

const PRIORITY = z.enum(["low", "normal", "high"]);
const opt = (v: FormDataEntryValue | null) => (String(v ?? "").trim() || null);

async function attachFiles(
  supabase: Awaited<ReturnType<typeof requireUser>>["supabase"], userId: string, consultationId: string, formData: FormData,
) {
  for (const f of formData.getAll("files")) {
    if (f instanceof File && f.size > 0) {
      await saveConsultationFile(supabase, userId, consultationId,
        { name: f.name, type: f.type, bytes: Buffer.from(await f.arrayBuffer()) });
    }
  }
}

export async function createConsultation(formData: FormData) {
  const { supabase, user, profile } = await requireUser();
  const title = z.string().min(1).max(200).parse(formData.get("title"));
  const body = z.string().min(1).parse(formData.get("body"));
  const { data, error } = await supabase.from("consultations").insert({
    title, body, contract_id: opt(formData.get("contract_id")), advisory_lawyer_id: opt(formData.get("advisory_lawyer_id")),
    template_id: opt(formData.get("template_id")), concerns: opt(formData.get("concerns")),
    priority: PRIORITY.catch("normal").parse(formData.get("priority")), desired_deadline: opt(formData.get("desired_deadline")),
    department_id: profile.department_id, created_by: user.id,
  }).select("id").single();
  if (error || !data) throw new Error("相談の作成に失敗しました");
  await supabase.from("consultation_entries").insert({ consultation_id: data.id, kind: "question", body, created_by: user.id });
  await attachFiles(supabase, user.id, data.id, formData);
  await audit({ action: "consultation.create", targetType: "consultation", targetId: data.id, actorId: user.id });
  redirect(`/consultations/${data.id}`);
}

export async function updateConsultationInfo(id: string, formData: FormData) {
  const { supabase, user } = await requireUser();
  const { error } = await supabase.from("consultations").update({
    contract_id: opt(formData.get("contract_id")), template_id: opt(formData.get("template_id")),
    advisory_lawyer_id: opt(formData.get("advisory_lawyer_id")), concerns: opt(formData.get("concerns")),
    priority: PRIORITY.catch("normal").parse(formData.get("priority")), desired_deadline: opt(formData.get("desired_deadline")),
  }).eq("id", id);
  if (error) throw new Error("更新に失敗しました(権限がない可能性があります)");
  await audit({ action: "consultation.update", targetType: "consultation", targetId: id, actorId: user.id });
  revalidatePath(`/consultations/${id}`);
}

export async function uploadConsultationFile(id: string, formData: FormData) {
  const { supabase, user } = await requireUser();
  const { data: c } = await supabase.from("consultations").select("id").eq("id", id).single();
  if (!c) throw new Error("相談が見つかりません");
  await attachFiles(supabase, user.id, id, formData);
  await audit({ action: "consultation.file_upload", targetType: "consultation", targetId: id, actorId: user.id });
  revalidatePath(`/consultations/${id}`);
}

/** 弁護士向け依頼書をAIで下書き作成(契約書本文・添付・ひな形・AIレビュー指摘を材料にする)。外部送信はしない。 */
export async function generateRequest(id: string) {
  const { supabase, user } = await requireUser();
  const { data: c } = await supabase.from("consultations").select("*").eq("id", id).single();
  if (!c) throw new Error("相談が見つかりません");

  const documents: { label: string; text: string }[] = [];
  let contractTitle: string | null = null;
  let findings: Parameters<typeof generateLawyerRequest>[0]["findings"] = [];
  if (c.contract_id) {
    const { data: ct } = await supabase.from("contracts").select("title").eq("id", c.contract_id).single();
    contractTitle = ct?.title ?? null;
    const { data: f } = await supabase.from("contract_files").select("id, file_name").eq("contract_id", c.contract_id)
      .in("kind", ["draft", "imported"]).order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (f) documents.push({ label: `契約書: ${f.file_name}`, text: (await loadFileText(supabase, f.id).catch(() => "")).slice(0, 40_000) });
    const { data: r } = await supabase.from("reviews").select("review_findings(severity, kind, clause_ref, reason, suggestion, resolved)")
      .eq("contract_id", c.contract_id).order("created_at", { ascending: false }).limit(1).maybeSingle();
    findings = (r?.review_findings ?? []).filter((x: { resolved: boolean }) => !x.resolved).slice(0, 20);
  }
  const { data: files } = await supabase.from("consultation_files").select("file_name, storage_path").eq("consultation_id", id).order("created_at");
  for (const f of files ?? []) {
    const t = await extractText(f.file_name, await downloadFile(f.storage_path)).catch(() => "");
    if (t.trim()) documents.push({ label: `添付: ${f.file_name}`, text: t.slice(0, 30_000) });
  }
  let template: { name: string; body: string } | null = null;
  if (c.template_id) ({ data: template } = await supabase.from("templates").select("name, body").eq("id", c.template_id).single());
  const { data: lawyer } = c.advisory_lawyer_id
    ? await supabase.from("advisory_lawyers").select("firm_name, lawyer_name").eq("id", c.advisory_lawyer_id).single()
    : { data: null };

  const body = await generateLawyerRequest({
    title: c.title, body: c.body, concerns: c.concerns, priority: c.priority, desiredDeadline: c.desired_deadline,
    lawyer, contractTitle, documents, templateName: template?.name ?? null, templateBody: template?.body ?? null, findings,
  });
  await insertRequestVersion(supabase, user.id, id, body, true);
  await audit({ action: "consultation.request_generate", targetType: "consultation", targetId: id, actorId: user.id });
  revalidatePath(`/consultations/${id}`);
}

export async function saveRequestVersion(id: string, formData: FormData) {
  const { supabase, user } = await requireUser();
  const body = z.string().min(1).parse(formData.get("body"));
  await insertRequestVersion(supabase, user.id, id, body, false);
  await audit({ action: "consultation.request_edit", targetType: "consultation", targetId: id, actorId: user.id });
  revalidatePath(`/consultations/${id}`);
}

async function insertRequestVersion(
  supabase: Awaited<ReturnType<typeof requireUser>>["supabase"], userId: string, id: string, body: string, ai: boolean,
) {
  const { data: last } = await supabase.from("lawyer_requests").select("version").eq("consultation_id", id)
    .order("version", { ascending: false }).limit(1).maybeSingle();
  const { error } = await supabase.from("lawyer_requests").insert({
    consultation_id: id, version: (last?.version ?? 0) + 1, body, ai_generated: ai, created_by: userId,
  });
  if (error) throw new Error("依頼書の保存に失敗しました(権限がない可能性があります)");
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

/** 社外弁護士の回答。割り当て済みの相談にだけ書ける(RLSで強制)。ステータス更新はRLS通過後にサーバーで行う。 */
export async function addLawyerAnswer(id: string, formData: FormData) {
  const { supabase, user, profile } = await requireUser();
  if (profile.role !== "lawyer") throw new Error("弁護士ロールのみ実行できます");
  const body = z.string().min(1).max(20000).parse(formData.get("body"));
  // 割り当てられた相談か(RLSで見えなければ不可)。ファイル保存の前に確認する
  const { data: mine } = await supabase.from("consultations").select("id").eq("id", id).maybeSingle();
  if (!mine) throw new Error("この相談は割り当てられていません");
  const { data: me } = await supabase.from("advisory_lawyers").select("lawyer_name").eq("user_id", user.id).maybeSingle();
  await attachFiles(supabase, user.id, id, formData);
  const { error } = await supabase.from("consultation_entries").insert({
    consultation_id: id, kind: "lawyer_answer", body, lawyer_name: me?.lawyer_name ?? profile.display_name, created_by: user.id,
  });
  if (error) throw new Error("回答の送信に失敗しました(この相談は割り当てられていない可能性があります)");
  await createAdminClient().from("consultations").update({ status: "answered" }).eq("id", id);
  await audit({ action: "consultation.lawyer_answer", targetType: "consultation", targetId: id, actorId: user.id });
  revalidatePath(`/consultations/${id}`);
}

/** 担当の顧問弁護士へ「相談が届いています」とメールで知らせる。内容は載せず、ログインURLのみ。ボタンを押したときだけ送信。 */
export async function notifyLawyerByEmail(id: string, _prev: { ok: boolean; message: string } | null): Promise<{ ok: boolean; message: string }> { // eslint-disable-line @typescript-eslint/no-unused-vars
  const { supabase, user, profile } = await requireUser();
  if (profile.role === "lawyer") return { ok: false, message: "この操作はできません" };
  if (!mailConfigured()) return { ok: false, message: "メール送信の設定がまだ済んでいません(管理者が設定すると使えます)" };
  const { data: c } = await supabase.from("consultations").select("priority, desired_deadline, advisory_lawyer_id").eq("id", id).single();
  if (!c?.advisory_lawyer_id) return { ok: false, message: "相談先の顧問弁護士を選択して保存してください" };
  const { data: l } = await supabase.from("advisory_lawyers").select("lawyer_name, email").eq("id", c.advisory_lawyer_id).single();
  if (!l?.email) return { ok: false, message: "顧問弁護士のメールアドレスが登録されていません" };
  const base = process.env.APP_URL ?? "https://legal-core-kappa.vercel.app";
  const pri = ({ low: "低", normal: "通常", high: "高" } as Record<string, string>)[c.priority] ?? c.priority;
  try {
    await sendMail(l.email, "【ご相談】新しいご相談が届いています",
      `${l.lawyer_name} 先生\n\nいつもお世話になっております。\n新しいご相談が届いております。\n\n優先度: ${pri}\n希望回答期限: ${c.desired_deadline ?? "指定なし"}\n\n内容は、下記よりログインのうえご確認ください。\n${base}/consultations/${id}\n\n※本メールには相談の内容は含まれていません。\n※本システムのAI出力は法的な最終判断ではありません。\n`);
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "メール送信に失敗しました" };
  }
  await supabase.from("consultation_entries").insert({ consultation_id: id, kind: "action", body: `${l.lawyer_name}先生へメールで通知しました`, created_by: user.id });
  await audit({ action: "consultation.notify_lawyer", targetType: "consultation", targetId: id, actorId: user.id });
  revalidatePath(`/consultations/${id}`);
  return { ok: true, message: `${l.lawyer_name}先生にメールを送りました` };
}
