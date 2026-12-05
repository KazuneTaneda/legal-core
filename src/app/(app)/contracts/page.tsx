import { createClient } from "@/lib/supabase/server";
import { Badge } from "@/components/ui/badge";

export const dynamic = "force-dynamic";

export default async function ContractsPage() {
  const supabase = await createClient();
  // RLSにより、閲覧権限のある契約のみ返る
  const { data: contracts, error } = await supabase
    .from("contracts")
    .select("id, contract_no, title, contract_type, counterparty, end_date, status")
    .order("created_at", { ascending: false });

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">契約台帳</h1>
      {error && <p className="text-sm text-red-600">読み込みに失敗しました</p>}
      <div className="overflow-x-auto rounded-xl border bg-white">
        <table className="w-full text-sm">
          <thead className="bg-neutral-100 text-left">
            <tr>
              {["契約ID", "件名", "類型", "相手方", "終了日", "状態"].map((h) => (
                <th key={h} className="px-3 py-2 font-medium">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {(contracts ?? []).map((c) => (
              <tr key={c.id} className="border-t">
                <td className="px-3 py-2">{c.contract_no}</td>
                <td className="px-3 py-2">{c.title}</td>
                <td className="px-3 py-2">{c.contract_type}</td>
                <td className="px-3 py-2">{c.counterparty}</td>
                <td className="px-3 py-2">{c.end_date}</td>
                <td className="px-3 py-2"><Badge>{c.status}</Badge></td>
              </tr>
            ))}
            {(contracts ?? []).length === 0 && (
              <tr><td colSpan={6} className="px-3 py-8 text-center text-neutral-500">契約がありません</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
