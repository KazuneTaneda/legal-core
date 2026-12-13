"use server";
import { z } from "zod";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireUser, isLegal } from "@/lib/session";
import { audit } from "@/lib/audit";
import { saveContractFile, type FileKind } from "@/lib/files";
import { syncContractAlerts } from "@/lib/alerts";
import { runReview, generateDraft } from "@/lib/review";
import { textToDocx, fillTemplate } from "@/lib/docx";

const opt = (s: z.ZodString) => z.preprocess((v) => (v === "" || v == null ? undefined : v), s.optional());
const contractSchema = z.object({
  title: z.string().min(1, "件名は必須です").max(200),
  contract_type: z.string().min(1, "契約類型は必須です").max(100),
  business_unit: z.enum(["recruit_consulting", "consulting", "placement", "other"], { message: "部門種別を選択してください" }),
  counterparty: opt(z.string().max(200)),
  amount: z.preprocess((v) => (v === "" || v == null ? undefined : Number(v)), z.number().nonnegative().optional()),
  signed_on: opt(z.string()), start_date: opt(z.string()), end_date: opt(z.string()),
  cancel_notice_deadline: opt(z.string()),
  auto_renew: z.preprocess((v) => v === "on", z.boolean()),
});

const fileFrom = async (f: FormDataEntryValue | null) =>
  f instanceof File && f.size > 0 ? { name: f.name, type: f.type, bytes: Buffer.from(await f.arrayBuffer()) } : null;

export async function createContract(formData: FormData) {
  const { supabase, user, profile } = await requireUser();
  const parsed = contractSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) throw new Error(parsed.error.issues[0].message);
  const { data, error } = await supabase.from("contracts").insert({
    ...parsed.data, department_id: profile.department_id, owner_id: user.id, created_by: user.id,
  }).select("id").single();
  if (error || !data) throw new Error("契約の登録に失敗しました");
  const file = await fileFrom(formData.get("file"));
  if (file) await saveContractFile(supabase, user.id, data.id, file, "imported");
  await syncContractAlerts(supabase, data.id);
  await audit({ action: "contract.create", targetType: "contract", targetId: data.id, actorId: user.id });
  redirect(`/contracts/${data.id}`);
}

export async function updateContract(id: string, formData: FormData) {
  const { supabase, user } = await requireUser();
  const parsed = contractSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) throw new Error(parsed.error.issues[0].message);
  const patch = {
    ...parsed.data,
    amount: parsed.data.amount ?? null, counterparty: parsed.data.counterparty ?? null,
    signed_on: parsed.data.signed_on ?? null, start_date: parsed.data.start_date ?? null,
    end_date: parsed.data.end_date ?? null, cancel_notice_deadline: parsed.data.cancel_notice_deadline ?? null,
  };
  const { error } = await supabase.from("contracts").update(patch).eq("id", id);
  if (error) throw new Error("更新に失敗しました(権限がない可能性があります)");
  await syncContractAlerts(supabase, id);
  await audit({ action: "contract.update", targetType: "contract", targetId: id, actorId: user.id });
  revalidatePath(`/contracts/${id}`);
}

// 社内承認フロー: 承認(approved)は法務/管理者のみ。締結後ステータスは手動連携で更新。
const STATUS = ["draft","in_review","pending_approval","approved","sent","signed","active","expired","terminated"] as const;
export async function setStatus(id: string, formData: FormData) {
  const { supabase, user, profile } = await requireUser();
  const status = z.enum(STATUS).parse(formData.get("status"));
  if (["approved", "sent", "signed"].includes(status) && !isLegal(profile.role) && profile.role !== "manager")
    throw new Error("このステータスへの変更は管理職・法務のみ可能です");
  const patch: Record<string, unknown> = { status };
  if (status === "signed" && formData.get("signed_on")) patch.signed_on = String(formData.get("signed_on"));
  const { error } = await supabase.from("contracts").update(patch).eq("id", id);
  if (error) throw new Error("ステータス更新に失敗しました");
  await audit({ action: "contract.status", targetType: "contract", targetId: id, actorId: user.id, detail: { status } });
  revalidatePath(`/contracts/${id}`);
}

export async function uploadContractFile(id: string, formData: FormData) {
  const { supabase, user } = await requireUser();
  const kind = z.enum(["imported", "signed", "evidence", "attachment"]).parse(formData.get("kind")) as FileKind;
  const file = await fileFrom(formData.get("file"));
  if (!file) throw new Error("ファイルを選択してください");
  const { data: c } = await supabase.from("contracts").select("id").eq("id", id).single();
  if (!c) throw new Error("契約が見つかりません");
  await saveContractFile(supabase, user.id, id, file, kind);
  await audit({ action: "file.upload", targetType: "contract", targetId: id, actorId: user.id, detail: { kind, name: file.name } });
  revalidatePath(`/contracts/${id}`);
}

export async function startReview(id: string, formData: FormData) {
  const { supabase, user } = await requireUser();
  const fileId = String(formData.get("file_id") ?? "");
  const templateId = String(formData.get("template_id") ?? "") || undefined;
  if (!fileId) throw new Error("レビュー対象のファイルを選択してください");
  const reviewId = await runReview(supabase, user.id, { contractId: id, fileId, templateId });
  await audit({ action: "review.run", targetType: "contract", targetId: id, actorId: user.id, detail: { reviewId } });
  revalidatePath(`/contracts/${id}`);
}

export async function resolveFinding(contractId: string, findingId: string, resolved: boolean) {
  const { supabase, user } = await requireUser();
  await supabase.from("review_findings").update({ resolved }).eq("id", findingId);
  await audit({ action: "review.finding_resolve", targetType: "finding", targetId: findingId, actorId: user.id, detail: { resolved } });
  revalidatePath(`/contracts/${contractId}`);
}

export async function addExternalLink(id: string, formData: FormData) {
  const { supabase, user } = await requireUser();
  const system_name = z.string().min(1).max(50).parse(formData.get("system_name"));
  const external_id = z.string().min(1).max(200).parse(formData.get("external_id"));
  const { error } = await supabase.from("contract_external_links").insert({ contract_id: id, system_name, external_id });
  if (error) throw new Error("同じ外部システムIDが既に別の契約に紐づいています");
  await audit({ action: "link.add", targetType: "contract", targetId: id, actorId: user.id, detail: { system_name } });
  revalidatePath(`/contracts/${id}`);
}

export async function addCustomAlert(id: string, formData: FormData) {
  const { supabase, user } = await requireUser();
  const due_date = z.string().min(8).parse(formData.get("due_date"));
  const label = z.string().min(1).max(100).parse(formData.get("label"));
  const { data: a, error } = await supabase.from("alerts").insert({ contract_id: id, kind: "custom", due_date, label }).select("id").single();
  if (error || !a) throw new Error("アラートの作成に失敗しました");
  const recipients = formData.getAll("recipients").map(String).filter(Boolean);
  const ids = recipients.length ? recipients : [user.id];
  await supabase.from("alert_recipients").insert(ids.map((user_id) => ({ alert_id: a.id, user_id })));
  revalidatePath(`/contracts/${id}`);
}

/** 下書き(AI生成 or テンプレート差し込み)から契約を作成し、Wordとして保存。 */
export async function createDraftContract(formData: FormData) {
  const { supabase, user, profile } = await requireUser();
  const title = z.string().min(1).max(200).parse(formData.get("title"));
  const contract_type = z.string().min(1).max(100).parse(formData.get("contract_type"));
  const business_unit = z.enum(["recruit_consulting", "consulting", "placement", "other"], { message: "部門種別を選択してください" })
    .parse(formData.get("business_unit"));
  const counterparty = String(formData.get("counterparty") ?? "") || null;
  const templateId = String(formData.get("template_id") ?? "");
  const mode = String(formData.get("mode"));
  let body = "";
  let std: string | undefined;
  if (templateId) {
    const { data: t } = await supabase.from("templates").select("body").eq("id", templateId).single();
    std = t?.body;
  }
  if (mode === "ai") {
    body = await generateDraft(contract_type, String(formData.get("conditions") ?? ""), std);
  } else {
    if (!std) throw new Error("テンプレートを選択してください");
    const vars: Record<string, string> = {};
    for (const [k, v] of formData.entries()) if (k.startsWith("var_")) vars[k.slice(4)] = String(v);
    body = fillTemplate(std, vars);
  }
  const { data: c, error } = await supabase.from("contracts").insert({
    title, contract_type, business_unit, counterparty, department_id: profile.department_id, owner_id: user.id, created_by: user.id,
  }).select("id").single();
  if (error || !c) throw new Error("契約の作成に失敗しました");
  const docx = await textToDocx(title, body);
  await saveContractFile(supabase, user.id, c.id, {
    name: `${title}_draft.docx`, bytes: docx,
    type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  }, "draft");
  await audit({ action: "draft.create", targetType: "contract", targetId: c.id, actorId: user.id, detail: { mode } });
  redirect(`/contracts/${c.id}`);
}

/** 編集した本文を新バージョンの下書き(Word)として保存。 */
export async function saveDraftVersion(id: string, formData: FormData) {
  const { supabase, user } = await requireUser();
  const body = z.string().min(1).parse(formData.get("body"));
  const { data: c } = await supabase.from("contracts").select("title").eq("id", id).single();
  if (!c) throw new Error("契約が見つかりません");
  const docx = await textToDocx(c.title, body);
  const r = await saveContractFile(supabase, user.id, id, {
    name: `${c.title}_draft.docx`, bytes: docx,
    type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  }, "draft");
  if (r.duplicated) throw new Error("内容が変更されていません");
  await audit({ action: "draft.version", targetType: "contract", targetId: id, actorId: user.id });
  revalidatePath(`/contracts/${id}`);
}

/** 社外弁護士への開示(閲覧のみ)の切り替え。法務・管理者のみ。 */
export async function setLawyerVisible(id: string, visible: boolean) {
  const { supabase, user, profile } = await requireUser();
  if (!isLegal(profile.role)) throw new Error("法務・管理者のみ実行できます");
  const { error } = await supabase.from("contracts").update({ lawyer_visible: visible }).eq("id", id);
  if (error) throw new Error("更新に失敗しました");
  await audit({ action: "contract.lawyer_visible", targetType: "contract", targetId: id, actorId: user.id, detail: { visible } });
  revalidatePath(`/contracts/${id}`);
}
