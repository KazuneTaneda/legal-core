import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { extractText } from "@/lib/extract";
import { downloadFile } from "@/lib/files";

export async function loadFileText(supabase: SupabaseClient, fileId: string) {
  const { data: f } = await supabase.from("contract_files").select("file_name, storage_path").eq("id", fileId).single();
  if (!f) return "";
  return extractText(f.file_name, await downloadFile(f.storage_path));
}
