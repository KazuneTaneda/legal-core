import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { fieldCls } from "@/lib/utils";
import { createConsultation } from "./actions";

export const dynamic = "force-dynamic";
const ST: Record<string, string> = { open: "対応中", answered: "回答あり", closed: "完了" };

export default async function Consultations({ searchParams }: { searchParams: Promise<{ q?: string; contract?: string }> }) {
  const { q, contract } = await searchParams;
  const supabase = await createClient();
  let ids: string[] | null = null;
  if (q) {
    // 過去の質問・弁護士回答の本文も横断検索
    const s = q.replace(/[%,()]/g, " ");
    const { data: es } = await supabase.from("consultation_entries").select("consultation_id").ilike("body", `%${s}%`).limit(200);
    ids = [...new Set((es ?? []).map((e) => e.consultation_id))];
  }
  let query = supabase.from("consultations").select("id, title, status, created_at").order("created_at", { ascending: false }).limit(100);
  if (q) {
    const s = q.replace(/[%,()]/g, " ");
    query = query.or(`title.ilike.%${s}%,body.ilike.%${s}%${ids?.length ? `,id.in.(${ids.join(",")})` : ""}`);
  }
  const { data: list } = await query;
  const { data: lawyers } = await supabase.from("advisory_lawyers").select("id, firm_name, lawyer_name").eq("active", true).order("created_at");

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">弁護士相談</h1>
      <form className="max-w-md"><input name="q" defaultValue={q} placeholder="過去の相談・回答を検索" className={fieldCls} /></form>
      <Card>
        <ul className="divide-y text-sm">
          {(list ?? []).map((c) => (
            <li key={c.id} className="flex items-center justify-between py-2">
              <Link className="text-blue-700 underline" href={`/consultations/${c.id}`}>{c.title}</Link>
              <span className="flex items-center gap-2 text-neutral-500">{new Date(c.created_at).toLocaleDateString("ja-JP")}<Badge>{ST[c.status]}</Badge></span>
            </li>
          ))}
          {!list?.length && <li className="py-2 text-neutral-500">相談がありません</li>}
        </ul>
      </Card>
      <Card className="space-y-3">
        <h2 className="font-semibold">相談を作成</h2>
        <form action={createConsultation} className="space-y-3 text-sm">
          {contract && <input type="hidden" name="contract_id" value={contract} />}
          {contract && <p className="text-xs text-neutral-500">契約に紐づけて作成します(契約書は契約詳細から参照できます)。</p>}
          <select name="advisory_lawyer_id" className={fieldCls}>
            <option value="">相談先の顧問弁護士(任意)</option>
            {(lawyers ?? []).map((l) => <option key={l.id} value={l.id}>{l.firm_name}/{l.lawyer_name}</option>)}
          </select>
          <input name="title" required placeholder="件名" className={fieldCls} />
          <textarea name="body" required rows={6} placeholder="相談内容" className={fieldCls} />
          <Button type="submit">作成</Button>
        </form>
      </Card>
    </div>
  );
}
