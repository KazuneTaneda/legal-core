import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { textToDocx } from "@/lib/docx";
import { audit } from "@/lib/audit";

// 弁護士向け依頼書のWord出力(送信はしない。ダウンロードして担当者が手動で送る)
export async function GET(_req: Request, { params }: { params: Promise<{ id: string; rid: string }> }) {
  const { id, rid } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return new NextResponse("Unauthorized", { status: 401 });
  const { data: r } = await supabase.from("lawyer_requests").select("body, version").eq("id", rid).eq("consultation_id", id).single();
  const { data: c } = await supabase.from("consultations").select("title").eq("id", id).single();
  if (!r || !c) return new NextResponse("Not found", { status: 404 });
  const docx = await textToDocx(`弁護士ご相談・レビュー依頼書`, r.body);
  await audit({ action: "consultation.request_download", targetType: "consultation", targetId: id, actorId: user.id, detail: { version: r.version } });
  const name = encodeURIComponent(`${c.title}_依頼書_v${r.version}.docx`);
  return new NextResponse(new Uint8Array(docx), {
    headers: {
      "content-type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "content-disposition": `attachment; filename*=UTF-8''${name}`,
    },
  });
}
