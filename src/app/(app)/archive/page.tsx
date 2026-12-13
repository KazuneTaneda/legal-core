import { requireUser } from "@/lib/session";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { CONTRACT_STATUS_LABEL } from "@/lib/utils";

export const dynamic = "force-dynamic";

/** 社外弁護士向け: 「弁護士に開示」された過去の契約書(閲覧・ダウンロードのみ)。RLSで開示分以外は見えない。 */
export default async function Archive() {
  const { supabase } = await requireUser();
  const { data: list } = await supabase.from("contracts").select("id, contract_no, title, counterparty, status, signed_on")
    .order("created_at", { ascending: false }).limit(200);
  const ids = (list ?? []).map((c) => c.id);
  const { data: files } = ids.length
    ? await supabase.from("contract_files").select("id, contract_id, file_name, kind").in("contract_id", ids).order("created_at", { ascending: false })
    : { data: [] as { id: string; contract_id: string; file_name: string; kind: string }[] };
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">過去の契約書</h1>
      <p className="text-sm text-neutral-600">当社が開示した契約書のみ表示されます(閲覧・ダウンロード専用)。</p>
      {(list ?? []).map((c) => (
        <Card key={c.id} className="space-y-1 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-semibold">{c.title}</p><Badge>{CONTRACT_STATUS_LABEL[c.status] ?? c.status}</Badge>
          </div>
          <p className="text-xs text-neutral-500">{c.contract_no}{c.counterparty && `・${c.counterparty}`}{c.signed_on && `・締結 ${c.signed_on}`}</p>
          <ul>
            {(files ?? []).filter((f) => f.contract_id === c.id).map((f) => (
              <li key={f.id} className="flex flex-wrap justify-between gap-x-3 py-1"><span className="min-w-0 break-all">{f.file_name}</span><a className="text-blue-700 underline" href={`/files/${f.id}`}>ダウンロード</a></li>
            ))}
          </ul>
        </Card>
      ))}
      {!list?.length && <p className="text-sm text-neutral-500">開示されている契約書はまだありません。</p>}
    </div>
  );
}
