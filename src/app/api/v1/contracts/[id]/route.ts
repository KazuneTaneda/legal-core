import { z } from "zod";
import { authenticate, json, err, auditApi, findContract, PUBLIC_COLUMNS } from "@/lib/api";
import { createAdminClient } from "@/lib/supabase/admin";

const d = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable();
const patchSchema = z.object({
  title: z.string().min(1).max(200), contract_type: z.string().min(1).max(100), business_unit: z.enum(["recruit_consulting", "consulting", "placement", "other"]),
  counterparty: z.string().max(200).nullable(), amount: z.number().nonnegative().nullable(),
  signed_on: d, start_date: d, end_date: d, cancel_notice_deadline: d, auto_renew: z.boolean(),
  status: z.enum(["draft","in_review","pending_approval","approved","sent","signed","active","expired","terminated"]),
}).partial().strict();

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const a = await authenticate(req, "contracts:read");
  if ("error" in a) return a.error;
  const c = await findContract((await params).id, PUBLIC_COLUMNS);
  if (!c) return err("契約が見つかりません", 404);
  const { data: links } = await createAdminClient().from("contract_external_links").select("system_name, external_id").eq("contract_id", c.id as string);
  await auditApi(a.client.name, "api.contracts.get", c.id as string);
  return json({ data: { ...c, external_links: links ?? [] } });
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const a = await authenticate(req, "contracts:write");
  if ("error" in a) return a.error;
  const c = await findContract((await params).id, "id");
  if (!c) return err("契約が見つかりません", 404);
  const parsed = patchSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success || !Object.keys(parsed.data).length) return err("入力が不正です", 400);
  const { data, error } = await createAdminClient().from("contracts").update(parsed.data).eq("id", c.id as string).select(PUBLIC_COLUMNS).single();
  if (error) return err("更新に失敗しました", 500);
  await auditApi(a.client.name, "api.contracts.update", c.id as string, { fields: Object.keys(parsed.data) });
  return json({ data });
}
