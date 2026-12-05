import Link from "next/link";
import { requireUser } from "@/lib/session";
import { Card } from "@/components/ui/card";

export const dynamic = "force-dynamic";

export default async function AlertsPage() {
  const { supabase, user } = await requireUser();
  const today = new Date().toISOString().slice(0, 10);
  const { data: upcoming } = await supabase.from("alerts")
    .select("id, kind, label, due_date, days_before, contract_id, contracts(title, contract_no), alert_recipients(user_id)")
    .gte("due_date", today).order("due_date").limit(200);
  const { data: notices } = await supabase.from("alert_notifications")
    .select("id, days_before, sent_at, alerts(label, due_date, contract_id, contracts(title))")
    .eq("user_id", user.id).order("sent_at", { ascending: false }).limit(50);
  type Row = { id: string; due_date: string; label: string | null; days_before: number[]; contract_id: string; contracts: { title: string; contract_no: string } | { title: string; contract_no: string }[] | null };
  const title = (r: Row) => (Array.isArray(r.contracts) ? r.contracts[0] : r.contracts);
  const days = (d: string) => Math.ceil((new Date(d).getTime() - new Date(today).getTime()) / 86400000);

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">期限アラート</h1>
      <Card className="space-y-2">
        <h2 className="font-semibold">あなたへの通知履歴</h2>
        <ul className="text-sm">
          {(notices ?? []).map((n) => {
            const a = (Array.isArray(n.alerts) ? n.alerts[0] : n.alerts) as { label: string; due_date: string; contract_id: string; contracts: { title: string } | { title: string }[] } | null;
            const ct = a ? (Array.isArray(a.contracts) ? a.contracts[0] : a.contracts) : null;
            return <li key={n.id} className="border-b py-1">{new Date(n.sent_at).toLocaleDateString("ja-JP")}: {a && <Link className="text-blue-700 underline" href={`/contracts/${a.contract_id}`}>{ct?.title}</Link>} {a?.label}(期限 {a?.due_date}・{n.days_before}日前通知)</li>;
          })}
          {!notices?.length && <li className="text-neutral-500">通知はまだありません</li>}
        </ul>
      </Card>
      <Card className="space-y-2">
        <h2 className="font-semibold">今後の期限</h2>
        <ul className="text-sm">
          {((upcoming ?? []) as unknown as Row[]).map((a) => (
            <li key={a.id} className="flex flex-col gap-0.5 border-b py-2 sm:flex-row sm:justify-between sm:py-1">
              <span><Link className="text-blue-700 underline" href={`/contracts/${a.contract_id}`}>{title(a)?.title}</Link> {a.label}</span>
              <span className={days(a.due_date) <= 30 ? "font-semibold text-red-700" : ""}>{a.due_date}(あと{days(a.due_date)}日)</span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
