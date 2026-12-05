import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { AI_DISCLAIMER } from "@/lib/ai/provider";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { fieldCls } from "@/lib/utils";
import { addEntry, aiSummarize, setConsultationStatus } from "../actions";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
const K: Record<string, string> = { question: "相談", lawyer_answer: "弁護士回答", action: "対応・修正履歴", note: "メモ" };

export default async function ConsultationDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: c } = await supabase.from("consultations").select("*").eq("id", id).single();
  if (!c) notFound();
  const { data: entries } = await supabase.from("consultation_entries").select("*").eq("consultation_id", id).order("created_at");
  const { data: contract } = c.contract_id
    ? await supabase.from("contracts").select("id, title, contract_no").eq("id", c.contract_id).single()
    : { data: null };

  const { data: lawyer } = c.advisory_lawyer_id
    ? await supabase.from("advisory_lawyers").select("firm_name, lawyer_name, address, phone, email").eq("id", c.advisory_lawyer_id).single()
    : { data: null };

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">{c.title}</h1>
      {lawyer && (
        <p className="rounded-md bg-neutral-100 p-3 text-sm">相談先: {lawyer.firm_name}/{lawyer.lawyer_name}
          {lawyer.phone && `・TEL ${lawyer.phone}`}{lawyer.email && `・${lawyer.email}`}{lawyer.address && `・${lawyer.address}`}</p>
      )}
      {contract && <p className="text-sm">関連契約: <Link className="text-blue-700 underline" href={`/contracts/${contract.id}`}>{contract.contract_no} {contract.title}</Link>(契約書はこちらから参照・添付確認)</p>}
      <Card className="space-y-2">
        <div className="flex items-center justify-between"><h2 className="font-semibold">AIによる相談内容の整理</h2>
          <form action={aiSummarize.bind(null, id)}><Button variant="outline" type="submit">AIで整理(個人情報はマスキング)</Button></form></div>
        <p className="text-xs text-amber-900">{AI_DISCLAIMER}</p>
        {c.ai_summary ? <pre className="whitespace-pre-wrap font-sans text-sm">{c.ai_summary}</pre> : <p className="text-sm text-neutral-500">未実行</p>}
      </Card>
      <Card className="space-y-3">
        <h2 className="font-semibold">経過</h2>
        <ul className="space-y-3 text-sm">
          {(entries ?? []).map((e) => (
            <li key={e.id} className="rounded-md border p-3">
              <div className="mb-1 flex items-center gap-2"><Badge>{K[e.kind]}</Badge>{e.lawyer_name && <span>{e.lawyer_name}</span>}<span className="text-xs text-neutral-500">{new Date(e.created_at).toLocaleString("ja-JP")}</span></div>
              <p className="whitespace-pre-wrap">{e.body}</p>
            </li>
          ))}
        </ul>
        <form action={addEntry.bind(null, id)} className="space-y-2 text-sm">
          <div className="flex gap-2">
            <select name="kind" className={fieldCls + " max-w-[11rem]"}>
              <option value="lawyer_answer">弁護士回答を記録</option><option value="action">対応・修正を記録</option><option value="note">メモ</option><option value="question">追加の質問</option>
            </select>
            <input name="lawyer_name" placeholder="弁護士名(回答の場合)" className={fieldCls} />
          </div>
          <textarea name="body" required rows={4} className={fieldCls} />
          <Button type="submit">記録</Button>
        </form>
        <div className="flex gap-2 text-sm">
          <form action={setConsultationStatus.bind(null, id, "closed")}><Button variant="outline" type="submit">完了にする</Button></form>
          <form action={setConsultationStatus.bind(null, id, "open")}><Button variant="outline" type="submit">対応中に戻す</Button></form>
        </div>
      </Card>
    </div>
  );
}
