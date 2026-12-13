import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { signedUrl } from "@/lib/files";
import { audit } from "@/lib/audit";

// 議事録の添付: ログイン + RLS(法務/管理者のみ)で見えるものだけ、60秒の署名付きURLへ
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return new NextResponse("Unauthorized", { status: 401 });
  const { data: f } = await supabase.from("meeting_minute_files").select("storage_path, file_name").eq("id", id).single();
  if (!f) return new NextResponse("Not found", { status: 404 });
  await audit({ action: "minutes.file_download", targetType: "minutes_file", targetId: id, actorId: user.id });
  return NextResponse.redirect(await signedUrl(f.storage_path, f.file_name));
}
