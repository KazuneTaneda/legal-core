import { z } from "zod";
import { authenticate, json, err, auditApi, PUBLIC_COLUMNS } from "@/lib/api";
import { createAdminClient } from "@/lib/supabase/admin";

const d = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullish();
const createSchema = z.object({
  title: z.string().min(1).max(200),
  contract_type: z.string().min(1).max(100),
  business_unit: z.enum(["recruit_consulting", "consulting", "placement", "other"]).optional(),
  counterparty: z.string().max(200).nullish(),
  amount: z.number().nonnegative().nullish(),
  signed_on: d, start_date: d, end_date: d, cancel_notice_deadline: d,
  auto_renew: z.boolean().optional(),
  department_id: z.string().uuid().nullish(),
  owner_id: z.string().uuid().nullish(),
  external: z.object({ system_name: z.string().min(1).max(50), external_id: z.string().min(1).max(200) }).optional(),
});

// GET /api/v1/contracts?external_system=sfa&external_id=123&status=active&limit=50
export async function GET(req: Request) {
  const a = await authenticate(req, "contracts:read");
  if ("error" in a) return a.error;
  const u = new URL(req.url).searchParams;
  const admin = createAdminClient();
  let ids: string[] | null = null;
  if (u.get("external_system") && u.get("external_id")) {
    const { data } = await admin.from("contract_external_links").select("contract_id")
      .eq("system_name", u.get("external_system")!).eq("external_id", u.get("external_id")!);
    ids = (data ?? []).map((r) => r.contract_id);
    if (!ids.length) return json({ data: [] });
  }
  let q = admin.from("contracts").select(PUBLIC_COLUMNS).order("created_at", { ascending: false })
    .limit(Math.min(Number(u.get("limit") ?? 50) || 50, 200));
  if (ids) q = q.in("id", ids);
  if (u.get("status")) q = q.eq("status", u.get("status")!);
  if (u.get("business_unit")) q = q.eq("business_unit", u.get("business_unit")!);
  const { data, error } = await q;
  if (error) return err("取得に失敗しました", 500);
  await auditApi(a.client.name, "api.contracts.list");
  return json({ data });
}

// POST /api/v1/contracts  外部IDが既に紐づいていれば新規作成せず既存契約を返す(重複防止)
export async function POST(req: Request) {
  const a = await authenticate(req, "contracts:write");
  if ("error" in a) return a.error;
  const parsed = createSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return err("入力が不正です: " + parsed.error.issues[0].message, 400);
  const { external, ...fields } = parsed.data;
  const admin = createAdminClient();
  if (external) {
    const { data: link } = await admin.from("contract_external_links").select("contract_id")
      .eq("system_name", external.system_name).eq("external_id", external.external_id).maybeSingle();
    if (link) {
      const { data } = await admin.from("contracts").select(PUBLIC_COLUMNS).eq("id", link.contract_id).single();
      return json({ data, created: false });
    }
  }
  const { data, error } = await admin.from("contracts").insert(fields).select(PUBLIC_COLUMNS).single();
  if (error || !data) return err("作成に失敗しました", 500);
  const id = (data as unknown as { id: string }).id;
  if (external) await admin.from("contract_external_links").insert({ contract_id: id, ...external });
  await auditApi(a.client.name, "api.contracts.create", id);
  return json({ data, created: true }, 201);
}
