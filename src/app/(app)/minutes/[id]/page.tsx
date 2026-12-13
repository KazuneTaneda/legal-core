import { notFound, redirect } from "next/navigation";
import { requireUser, isLegal } from "@/lib/session";
import { Card } from "@/components/ui/card";
import { updateMinute } from "../actions";
import { MinuteFields } from "../_form";

export const dynamic = "force-dynamic";

export default async function MinuteDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, profile } = await requireUser();
  if (!isLegal(profile.role)) redirect("/contracts");
  const { data: m } = await supabase.from("meeting_minutes").select("*").eq("id", id).single();
  if (!m) notFound();
  const [{ data: files }, { data: lawyers }, { data: cons }] = await Promise.all([
    supabase.from("meeting_minute_files").select("id, file_name, created_at").eq("minute_id", id).order("created_at"),
    supabase.from("advisory_lawyers").select("id, firm_name, lawyer_name").eq("active", true),
    supabase.from("consultations").select("id, title").order("created_at", { ascending: false }).limit(200),
  ]);
  return (
    <div className="space-y-4">
      <h1 className="break-words text-xl font-semibold">{m.title}</h1>
      <Card className="space-y-2 text-sm">
        <h2 className="font-semibold">添付資料</h2>
        <ul>
          {(files ?? []).map((f) => <li key={f.id} className="flex flex-wrap justify-between gap-x-3 py-1.5"><span className="min-w-0 break-all">{f.file_name}</span><a className="text-blue-700 underline" href={`/minutes-files/${f.id}`}>ダウンロード</a></li>)}
          {!files?.length && <li className="text-neutral-500">なし</li>}
        </ul>
      </Card>
      <Card className="space-y-3">
        <h2 className="font-semibold">内容の編集・資料の追加</h2>
        <form action={updateMinute.bind(null, id)}>
          <MinuteFields v={m} lawyers={(lawyers ?? []).map((l) => ({ id: l.id, label: `${l.firm_name}/${l.lawyer_name}` }))}
            consultations={(cons ?? []).map((c) => ({ id: c.id, label: c.title }))} submit="保存" />
        </form>
      </Card>
    </div>
  );
}
