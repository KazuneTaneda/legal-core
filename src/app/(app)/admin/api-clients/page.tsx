import { redirect } from "next/navigation";
import { requireUser } from "@/lib/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { fieldCls } from "@/lib/utils";
import { createApiClient, deactivateApiClient } from "./actions";

export const dynamic = "force-dynamic";

export default async function ApiClientsPage({ searchParams }: { searchParams: Promise<{ key?: string }> }) {
  const { profile } = await requireUser();
  if (profile.role !== "admin") redirect("/contracts");
  const { key } = await searchParams;
  const { data: clients } = await createAdminClient().from("api_clients").select("id, name, scopes, active, created_at").order("created_at", { ascending: false });
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">共通API クライアント</h1>
      {key && (
        <Card className="space-y-1 border-amber-300 bg-amber-50">
          <p className="text-sm font-semibold">APIキー(この画面を閉じると二度と表示されません)</p>
          <code className="block break-all rounded bg-white p-2 text-sm">{key}</code>
        </Card>
      )}
      <Card>
        <ul className="divide-y text-sm">
          {(clients ?? []).map((c) => (
            <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span>{c.name}({c.scopes.join(", ")}){!c.active && "【無効】"}</span>
              {c.active && <form action={deactivateApiClient.bind(null, c.id)}><Button variant="outline" type="submit">無効化</Button></form>}
            </li>
          ))}
          {!clients?.length && <li className="py-2 text-neutral-500">クライアントがありません</li>}
        </ul>
      </Card>
      <Card className="space-y-3">
        <h2 className="font-semibold">クライアントを追加</h2>
        <form action={createApiClient} className="space-y-3 text-sm">
          <input name="name" required placeholder="利用システム名(例: SFA)" className={fieldCls} />
          <label className="mr-4"><input type="checkbox" name="scopes" value="contracts:read" defaultChecked /> 読み取り</label>
          <label><input type="checkbox" name="scopes" value="contracts:write" /> 書き込み</label>
          <div><Button type="submit">発行</Button></div>
        </form>
      </Card>
    </div>
  );
}
