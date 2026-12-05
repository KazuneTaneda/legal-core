import { z } from "zod";
import { authenticate, json, err, auditApi, findContract } from "@/lib/api";
import { createAdminClient } from "@/lib/supabase/admin";

const schema = z.object({ system_name: z.string().min(1).max(50), external_id: z.string().min(1).max(200) });

// 関連案件(外部システムのID)との紐づけ
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const a = await authenticate(req, "contracts:write");
  if ("error" in a) return a.error;
  const c = await findContract((await params).id, "id");
  if (!c) return err("契約が見つかりません", 404);
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return err("入力が不正です", 400);
  const { error } = await createAdminClient().from("contract_external_links").insert({ contract_id: c.id as string, ...parsed.data });
  if (error) return err("この外部IDは既に紐づいています", 409);
  await auditApi(a.client.name, "api.contracts.link", c.id as string, parsed.data);
  return json({ data: parsed.data }, 201);
}
