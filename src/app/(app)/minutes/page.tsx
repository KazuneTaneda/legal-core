import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser, isLegal } from "@/lib/session";
import { Card } from "@/components/ui/card";
import { fieldCls } from "@/lib/utils";
import { createMinute } from "./actions";
import { MinuteFields } from "./_form";

export const dynamic = "force-dynamic";

export default async function Minutes({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams;
  const { supabase, profile } = await requireUser();
  if (!isLegal(profile.role)) redirect("/contracts");
  let query = supabase.from("meeting_minutes").select("id, held_on, title, advisory_lawyers(lawyer_name)").order("held_on", { ascending: false }).limit(200);
  if (q) { const s = q.replace(/[%,()]/g, " "); query = query.or(`title.ilike.%${s}%,body.ilike.%${s}%`); }
  const [{ data: list }, { data: lawyers }, { data: cons }] = await Promise.all([
    query,
    supabase.from("advisory_lawyers").select("id, firm_name, lawyer_name").eq("active", true),
    supabase.from("consultations").select("id, title").order("created_at", { ascending: false }).limit(200),
  ]);
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">議事録(顧問弁護士との打合せ)</h1>
      <p className="text-sm text-neutral-600">法務・管理者のみ閲覧できます(社外の弁護士には表示されません)。</p>
      <form className="max-w-md"><input name="q" defaultValue={q} placeholder="件名・内容で検索" className={fieldCls} /></form>
      <Card>
        <ul className="divide-y text-sm">
          {(list ?? []).map((m) => {
            const lw = m.advisory_lawyers as unknown as { lawyer_name: string } | null;
            return (
              <li key={m.id} className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between sm:py-2">
                <Link className="text-blue-700 underline" href={`/minutes/${m.id}`}>{m.title}</Link>
                <span className="text-neutral-500">{m.held_on}{lw && `・${lw.lawyer_name}`}</span>
              </li>
            );
          })}
          {!list?.length && <li className="py-2 text-neutral-500">議事録がありません</li>}
        </ul>
      </Card>
      <Card className="space-y-3">
        <h2 className="font-semibold">議事録を登録</h2>
        <form action={createMinute}>
          <MinuteFields lawyers={(lawyers ?? []).map((l) => ({ id: l.id, label: `${l.firm_name}/${l.lawyer_name}` }))}
            consultations={(cons ?? []).map((c) => ({ id: c.id, label: c.title }))} submit="登録" />
        </form>
      </Card>
    </div>
  );
}
