import "server-only";
import { createHash } from "crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";

const BUCKET = "contracts";
const MAX_BYTES = 20 * 1024 * 1024;
const ALLOWED = [".docx", ".pdf", ".txt"];

/** 保存先の名前はASCIIのみ(日本語などの文字は保存先で拒否されるため)。元のファイル名はDBに保持し、ダウンロード時に使う。 */
function storageName(name: string) {
  const dot = name.lastIndexOf(".");
  const ext = dot >= 0 ? name.slice(dot).toLowerCase().replace(/[^a-z0-9.]/g, "") : "";
  const base = (dot >= 0 ? name.slice(0, dot) : name).replace(/[^A-Za-z0-9_-]/g, "_").replace(/_+/g, "_").slice(0, 60);
  return `${base || "file"}${ext}`;
}

export type FileKind = "draft" | "imported" | "signed" | "evidence" | "attachment";

/**
 * 契約ファイルを非公開バケットに保存。同じ内容(SHA-256)は重複保存しない。
 * 呼び出し側は `userClient`(RLS適用)で契約が見えることを確認済みであること。
 */
export async function saveContractFile(
  userClient: SupabaseClient,
  userId: string,
  contractId: string,
  file: { name: string; type: string; bytes: Buffer },
  kind: FileKind,
) {
  const lower = file.name.toLowerCase();
  if (!ALLOWED.some((e) => lower.endsWith(e))) throw new Error("対応形式は Word(.docx)・PDF・テキストです");
  if (file.bytes.length > MAX_BYTES) throw new Error("ファイルサイズは20MBまでです");
  if (file.bytes.length === 0) throw new Error("空のファイルです");

  const sha256 = createHash("sha256").update(file.bytes).digest("hex");
  const { data: existing } = await userClient
    .from("contract_files").select("id, version").eq("contract_id", contractId).eq("sha256", sha256).maybeSingle();
  if (existing) return { id: existing.id as string, duplicated: true };

  const { data: last } = await userClient
    .from("contract_files").select("version").eq("contract_id", contractId).eq("kind", kind)
    .order("version", { ascending: false }).limit(1).maybeSingle();
  const version = (last?.version ?? 0) + 1;

  const safe = storageName(file.name);
  const storagePath = `${contractId}/${sha256.slice(0, 16)}-${safe}`;
  const admin = createAdminClient();
  const { error: upErr } = await admin.storage.from(BUCKET).upload(storagePath, file.bytes, {
    contentType: file.type || "application/octet-stream",
    upsert: false,
  });
  if (upErr && !/exists/i.test(upErr.message)) throw new Error("ファイル保存に失敗しました");

  const { data, error } = await userClient.from("contract_files").insert({
    contract_id: contractId, kind, storage_path: storagePath, file_name: file.name,
    mime_type: file.type, sha256, version, uploaded_by: userId,
  }).select("id").single();
  if (error) throw new Error("ファイル情報の保存に失敗しました");
  return { id: data.id as string, duplicated: false };
}

export async function downloadFile(storagePath: string): Promise<Buffer> {
  const { data, error } = await createAdminClient().storage.from(BUCKET).download(storagePath);
  if (error || !data) throw new Error("ファイルの取得に失敗しました");
  return Buffer.from(await data.arrayBuffer());
}

/** 短寿命(60秒)の署名付きURL。 */
export async function signedUrl(storagePath: string, fileName: string) {
  const { data, error } = await createAdminClient().storage.from(BUCKET)
    .createSignedUrl(storagePath, 60, { download: fileName });
  if (error || !data) throw new Error("署名付きURLの発行に失敗しました");
  return data.signedUrl;
}

/** 相談に直接添付するファイル。同一内容は重複保存しない。呼び出し側で相談の閲覧権限を確認済みであること。 */
export async function saveConsultationFile(
  userClient: SupabaseClient,
  userId: string,
  consultationId: string,
  file: { name: string; type: string; bytes: Buffer },
) {
  const lower = file.name.toLowerCase();
  if (!ALLOWED.some((e) => lower.endsWith(e))) throw new Error("対応形式は Word(.docx)・PDF・テキストです");
  if (file.bytes.length > MAX_BYTES) throw new Error("ファイルサイズは20MBまでです");
  if (file.bytes.length === 0) throw new Error("空のファイルです");
  const sha256 = createHash("sha256").update(file.bytes).digest("hex");
  const { data: existing } = await userClient.from("consultation_files").select("id")
    .eq("consultation_id", consultationId).eq("sha256", sha256).maybeSingle();
  if (existing) return { id: existing.id as string, duplicated: true };

  const safe = storageName(file.name);
  const storagePath = `consultations/${consultationId}/${sha256.slice(0, 16)}-${safe}`;
  const { error: upErr } = await createAdminClient().storage.from(BUCKET).upload(storagePath, file.bytes, {
    contentType: file.type || "application/octet-stream", upsert: false,
  });
  if (upErr && !/exists/i.test(upErr.message)) throw new Error("ファイル保存に失敗しました");
  const { data, error } = await userClient.from("consultation_files").insert({
    consultation_id: consultationId, storage_path: storagePath, file_name: file.name,
    mime_type: file.type, sha256, uploaded_by: userId,
  }).select("id").single();
  if (error) throw new Error("ファイル情報の保存に失敗しました(権限がない可能性があります)");
  return { id: data.id as string, duplicated: false };
}

/** 議事録の添付。呼び出し側で議事録の閲覧権限(法務/管理者)を確認済みであること。 */
export async function saveMinuteFile(
  userClient: SupabaseClient,
  userId: string,
  minuteId: string,
  file: { name: string; type: string; bytes: Buffer },
) {
  const lower = file.name.toLowerCase();
  if (!ALLOWED.some((e) => lower.endsWith(e))) throw new Error("対応形式は Word(.docx)・PDF・テキストです");
  if (file.bytes.length > MAX_BYTES) throw new Error("ファイルサイズは20MBまでです");
  if (file.bytes.length === 0) throw new Error("空のファイルです");
  const sha256 = createHash("sha256").update(file.bytes).digest("hex");
  const { data: existing } = await userClient.from("meeting_minute_files").select("id")
    .eq("minute_id", minuteId).eq("sha256", sha256).maybeSingle();
  if (existing) return;
  const safe = storageName(file.name);
  const storagePath = `minutes/${minuteId}/${sha256.slice(0, 16)}-${safe}`;
  const { error: upErr } = await createAdminClient().storage.from(BUCKET).upload(storagePath, file.bytes, {
    contentType: file.type || "application/octet-stream", upsert: false,
  });
  if (upErr && !/exists/i.test(upErr.message)) throw new Error("ファイル保存に失敗しました");
  const { error } = await userClient.from("meeting_minute_files").insert({
    minute_id: minuteId, storage_path: storagePath, file_name: file.name, mime_type: file.type, sha256, uploaded_by: userId,
  });
  if (error) throw new Error("ファイル情報の保存に失敗しました(権限がない可能性があります)");
}
