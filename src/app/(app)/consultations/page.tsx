import Link from "next/link";
import { requireUser, isLawyer } from "@/lib/session";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { fieldCls } from "@/lib/utils";
import { PRIORITY_LABEL } from "@/lib/review";
import { createConsultation } from "./actions";

export const dynamic = "force-dynamic";
const ST: Record<string, string> = { open: "対応中", answered: "回答あり", closed: "完了" };

function LawyerList({ list }: { list: { id: string; title: string; status: string; created_at: string }[] }) {
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">ご相談一覧</h1>
      <p className="text-sm text-neutral-600">あなたに割り当てられたご相談のみ表示されます。</p>
      <Card>
        <ul className="divide-y text-sm">
          {list.map((c) => (
            <li key={c.id} className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between sm:py-2">
              <Link className="text-blue-700 underline" href={`/consultations/${c.id}`}>{c.title}</Link>
              <span className="flex items-center gap-2 text-neutral-500">{new Date(c.created_at).toLocaleDateString("ja-JP")}<Badge>{ST[c.status]}</Badge></span>
            </li>
          ))}
          {!list.length && <li className="py-2 text-neutral-500">現在、割り当てられたご相談はありません</li>}
        </ul>
      </Card>
    </div>
  );
}

export default async function Consultations({ searchParams }: { searchParams: Promise<{ q?: string; contract?: string }> }) {
  const { q, contract } = await searchParams;
  const { supabase, profile } = await requireUser();
  const lawyerView = isLawyer(profile.role);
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
  if (lawyerView) return <LawyerList list={list ?? []} />;
  const { data: lawyers } = await supabase.from("advisory_lawyers").select("id, firm_name, lawyer_name").eq("active", true).order("created_at");
  const { data: contracts } = await supabase.from("contracts").select("id, contract_no, title").order("created_at", { ascending: false }).limit(300);
  const { data: templates } = await supabase.from("templates").select("id, name").order("name");

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">弁護士相談</h1>
      <form className="max-w-md"><input name="q" defaultValue={q} placeholder="過去の相談・回答を検索" className={fieldCls} /></form>
      <Card>
        <ul className="divide-y text-sm">
          {(list ?? []).map((c) => (
            <li key={c.id} className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between sm:py-2">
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
          <input name="title" required placeholder="件名" className={fieldCls} />
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1"><span className="font-medium">対象の契約(登録済みの契約書)</span>
              <select name="contract_id" defaultValue={contract ?? ""} className={fieldCls}>
                <option value="">(紐づけなし)</option>
                {(contracts ?? []).map((c) => <option key={c.id} value={c.id}>{c.contract_no} {c.title}</option>)}
              </select></label>
            <label className="space-y-1"><span className="font-medium">対象のひな形</span>
              <select name="template_id" className={fieldCls}>
                <option value="">(なし)</option>
                {(templates ?? []).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select></label>
            <label className="space-y-1"><span className="font-medium">相談先の顧問弁護士</span>
              <select name="advisory_lawyer_id" className={fieldCls}>
                <option value="">(未選択)</option>
                {(lawyers ?? []).map((l) => <option key={l.id} value={l.id}>{l.firm_name}/{l.lawyer_name}</option>)}
              </select></label>
            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1"><span className="font-medium">優先度</span>
                <select name="priority" defaultValue="normal" className={fieldCls}>
                  {Object.entries(PRIORITY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select></label>
              <label className="space-y-1"><span className="font-medium">希望回答期限</span><input type="date" name="desired_deadline" className={fieldCls} /></label>
            </div>
          </div>
          <textarea name="body" required rows={4} placeholder="相談内容(経緯・状況)" className={fieldCls} />
          <textarea name="concerns" rows={4} placeholder="懸念点・弁護士に確認したいこと(依頼書の材料になります)" className={fieldCls} />
          <label className="block space-y-1"><span className="font-medium">資料を添付(Word/PDF、複数可)</span>
            <input type="file" name="files" multiple accept=".docx,.pdf,.txt" className="block" /></label>
          <Button type="submit">作成</Button>
        </form>
      </Card>
    </div>
  );
}
