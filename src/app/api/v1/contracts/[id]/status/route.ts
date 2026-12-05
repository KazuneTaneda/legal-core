import { authenticate, json, err, auditApi, findContract } from "@/lib/api";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const a = await authenticate(req, "contracts:read");
  if ("error" in a) return a.error;
  const c = await findContract((await params).id, "id, contract_no, status, signed_on, end_date, updated_at");
  if (!c) return err("契約が見つかりません", 404);
  await auditApi(a.client.name, "api.contracts.status", c.id as string);
  return json({ data: c });
}
