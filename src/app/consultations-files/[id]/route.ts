import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { signedUrl } from "@/lib/files";
import { audit } from "@/lib/audit";

// 相談の添付ファイル: ログイン + RLSで閲覧可能な相談のみ、60秒の署名付きURLへ
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return new NextResponse("Unauthorized", { status: 401 });
  const { data: f } = await supabase.from("consultation_files").select("storage_path, file_name").eq("id", id).single();
  if (!f) return new NextResponse("Not found", { status: 404 });
  await audit({ action: "consultation.file_download", targetType: "consultation_file", targetId: id, actorId: user.id });
  return NextResponse.redirect(await signedUrl(f.storage_path, f.file_name));
}
