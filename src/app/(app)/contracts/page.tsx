import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { Badge } from "@/components/ui/badge";
import { CONTRACT_STATUS_LABEL, BUSINESS_UNITS, BUSINESS_UNIT_LABEL, fieldCls } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function ContractsPage({ searchParams }: { searchParams: Promise<{ q?: string; unit?: string; status?: string }> }) {
  const { q, unit, status } = await searchParams;
  const supabase = await createClient();
  let query = supabase.from("contracts")
    .select("id, contract_no, title, contract_type, business_unit, counterparty, amount, end_date, cancel_notice_deadline, status")
    .order("created_at", { ascending: false }).limit(200);
  if (unit && BUSINESS_UNIT_LABEL[unit]) query = query.eq("business_unit", unit);
  if (status && CONTRACT_STATUS_LABEL[status]) query = query.eq("status", status);
  if (q) {
    const s = q.replace(/[%,()]/g, " ");
    query = query.or(`title.ilike.%${s}%,counterparty.ilike.%${s}%,contract_no.ilike.%${s}%,contract_type.ilike.%${s}%`);
  }
  const { data: contracts, error } = await query;
  // 部門別の件数(タブ表示用)
  const { data: unitRows } = await supabase.from("contracts").select("business_unit").limit(5000);
  const counts: Record<string, number> = {};
  for (const r of unitRows ?? []) counts[r.business_unit] = (counts[r.business_unit] ?? 0) + 1;
  const total = unitRows?.length ?? 0;
  const href = (u?: string) => {
    const p = new URLSearchParams();
    if (u) p.set("unit", u);
    if (q) p.set("q", q);
    if (status) p.set("status", status);
    const s = p.toString();
    return s ? `/contracts?${s}` : "/contracts";
  };
  const tab = (active: boolean) =>
    `shrink-0 whitespace-nowrap rounded-full border px-3 py-2 text-sm sm:py-1 ${active ? "bg-neutral-900 text-white" : "bg-white hover:bg-neutral-100"}`;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">契約台帳</h1>
        <div className="flex w-full gap-2 text-sm sm:w-auto">
          <Link className="flex-1 rounded-md bg-neutral-900 px-3 py-3 text-center text-white sm:flex-none sm:py-2" href="/contracts/new">既存契約を登録</Link>
          <Link className="flex-1 rounded-md border bg-white px-3 py-3 text-center sm:flex-none sm:py-2" href="/contracts/draft">契約書を新規作成</Link>
        </div>
      </div>
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0 [&::-webkit-scrollbar]:hidden">
        <Link className={tab(!unit)} href={href()}>すべて({total})</Link>
        {BUSINESS_UNITS.map((u) => (
          <Link key={u.value} className={tab(unit === u.value)} href={href(u.value)}>{u.label}({counts[u.value] ?? 0})</Link>
        ))}
      </div>
      <form className="flex max-w-2xl flex-wrap gap-2">
        {unit && <input type="hidden" name="unit" value={unit} />}
        <input name="q" defaultValue={q} placeholder="件名・相手方・契約IDで検索" className={fieldCls + " flex-1"} />
        <select name="status" defaultValue={status ?? ""} className={fieldCls + " sm:max-w-[12rem]"}>
          <option value="">すべての状態</option>
          {Object.entries(CONTRACT_STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <button className="h-11 rounded-md border bg-white px-4 text-sm sm:h-auto">絞り込み</button>
      </form>
      {error && <p className="text-sm text-red-600">読み込みに失敗しました</p>}
      {/* スマホ: カード表示 */}
      <ul className="space-y-3 md:hidden">
        {(contracts ?? []).map((c) => (
          <li key={c.id}>
            <Link href={`/contracts/${c.id}`} className="block space-y-2 rounded-xl border bg-white p-4 active:bg-neutral-50">
              <div className="flex items-start justify-between gap-2">
                <span className="font-medium leading-snug">{c.title}</span>
                <Badge className="shrink-0">{CONTRACT_STATUS_LABEL[c.status] ?? c.status}</Badge>
              </div>
              <p className="text-xs text-neutral-500">{c.contract_no}・{BUSINESS_UNIT_LABEL[c.business_unit]}</p>
              <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
                {c.counterparty && (<><dt className="text-neutral-500">相手方</dt><dd>{c.counterparty}</dd></>)}
                {c.contract_type && (<><dt className="text-neutral-500">類型</dt><dd>{c.contract_type}</dd></>)}
                {c.amount != null && (<><dt className="text-neutral-500">金額</dt><dd>{Number(c.amount).toLocaleString()}円</dd></>)}
                {c.end_date && (<><dt className="text-neutral-500">終了日</dt><dd>{c.end_date}</dd></>)}
                {c.cancel_notice_deadline && (<><dt className="text-neutral-500">解約通知</dt><dd>{c.cancel_notice_deadline}まで</dd></>)}
              </dl>
            </Link>
          </li>
        ))}
        {(contracts ?? []).length === 0 && <li className="rounded-xl border bg-white p-6 text-center text-sm text-neutral-500">契約がありません</li>}
      </ul>
      {/* PC: 表 */}
      <div className="hidden overflow-x-auto rounded-xl border bg-white md:block">
        <table className="w-full text-sm">
          <thead className="bg-neutral-100 text-left">
            <tr>{["契約ID", "件名", "部門", "類型", "相手方", "金額", "終了日", "解約通知期限", "状態"].map((h) => <th key={h} className="whitespace-nowrap px-3 py-2 font-medium">{h}</th>)}</tr>
          </thead>
          <tbody>
            {(contracts ?? []).map((c) => (
              <tr key={c.id} className="border-t hover:bg-neutral-50">
                <td className="whitespace-nowrap px-3 py-2">{c.contract_no}</td>
                <td className="px-3 py-2"><Link className="text-blue-700 underline" href={`/contracts/${c.id}`}>{c.title}</Link></td>
                <td className="whitespace-nowrap px-3 py-2">{BUSINESS_UNIT_LABEL[c.business_unit]}</td>
                <td className="px-3 py-2">{c.contract_type}</td>
                <td className="px-3 py-2">{c.counterparty}</td>
                <td className="px-3 py-2 text-right">{c.amount != null ? Number(c.amount).toLocaleString() : ""}</td>
                <td className="whitespace-nowrap px-3 py-2">{c.end_date}</td>
                <td className="whitespace-nowrap px-3 py-2">{c.cancel_notice_deadline}</td>
                <td className="px-3 py-2"><Badge>{CONTRACT_STATUS_LABEL[c.status] ?? c.status}</Badge></td>
              </tr>
            ))}
            {(contracts ?? []).length === 0 && <tr><td colSpan={9} className="px-3 py-8 text-center text-neutral-500">契約がありません</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
