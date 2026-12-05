import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { Badge } from "@/components/ui/badge";
import { CONTRACT_STATUS_LABEL, fieldCls } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function ContractsPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams;
  const supabase = await createClient();
  let query = supabase.from("contracts")
    .select("id, contract_no, title, contract_type, counterparty, amount, end_date, cancel_notice_deadline, status")
    .order("created_at", { ascending: false }).limit(200);
  if (q) {
    const s = q.replace(/[%,()]/g, " ");
    query = query.or(`title.ilike.%${s}%,counterparty.ilike.%${s}%,contract_no.ilike.%${s}%,contract_type.ilike.%${s}%`);
  }
  const { data: contracts, error } = await query;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">契約台帳</h1>
        <div className="flex gap-2 text-sm">
          <Link className="rounded-md bg-neutral-900 px-3 py-2 text-white" href="/contracts/new">既存契約を登録</Link>
          <Link className="rounded-md border bg-white px-3 py-2" href="/contracts/draft">契約書を新規作成</Link>
        </div>
      </div>
      <form className="max-w-md"><input name="q" defaultValue={q} placeholder="件名・相手方・契約IDで検索" className={fieldCls} /></form>
      {error && <p className="text-sm text-red-600">読み込みに失敗しました</p>}
      <div className="overflow-x-auto rounded-xl border bg-white">
        <table className="w-full text-sm">
          <thead className="bg-neutral-100 text-left">
            <tr>{["契約ID", "件名", "類型", "相手方", "金額", "終了日", "解約通知期限", "状態"].map((h) => <th key={h} className="whitespace-nowrap px-3 py-2 font-medium">{h}</th>)}</tr>
          </thead>
          <tbody>
            {(contracts ?? []).map((c) => (
              <tr key={c.id} className="border-t hover:bg-neutral-50">
                <td className="whitespace-nowrap px-3 py-2">{c.contract_no}</td>
                <td className="px-3 py-2"><Link className="text-blue-700 underline" href={`/contracts/${c.id}`}>{c.title}</Link></td>
                <td className="px-3 py-2">{c.contract_type}</td>
                <td className="px-3 py-2">{c.counterparty}</td>
                <td className="px-3 py-2 text-right">{c.amount != null ? Number(c.amount).toLocaleString() : ""}</td>
                <td className="whitespace-nowrap px-3 py-2">{c.end_date}</td>
                <td className="whitespace-nowrap px-3 py-2">{c.cancel_notice_deadline}</td>
                <td className="px-3 py-2"><Badge>{CONTRACT_STATUS_LABEL[c.status] ?? c.status}</Badge></td>
              </tr>
            ))}
            {(contracts ?? []).length === 0 && <tr><td colSpan={8} className="px-3 py-8 text-center text-neutral-500">契約がありません</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
