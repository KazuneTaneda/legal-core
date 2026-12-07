import { redirect } from "next/navigation";
import { requireUser } from "@/lib/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { deactivateApiClient } from "./actions";
import { ApiClientForm } from "./form";

export const dynamic = "force-dynamic";

export default async function ApiClientsPage() {
  const { profile } = await requireUser();
  if (profile.role !== "admin") redirect("/contracts");
  const { data: clients } = await createAdminClient().from("api_clients").select("id, name, scopes, active, created_at").order("created_at", { ascending: false });
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">共通API クライアント</h1>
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
        <ApiClientForm />
      </Card>
    </div>
  );
}
