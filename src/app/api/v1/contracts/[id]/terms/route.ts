import { authenticate, json, err, auditApi, findContract } from "@/lib/api";

// 契約条件(金額・期間・更新・通知期限)のみ返す。本文・ファイルは返さない。
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const a = await authenticate(req, "contracts:read");
  if ("error" in a) return a.error;
  const c = await findContract((await params).id, "id, contract_no, counterparty, amount, currency, signed_on, start_date, end_date, auto_renew, cancel_notice_deadline");
  if (!c) return err("契約が見つかりません", 404);
  await auditApi(a.client.name, "api.contracts.terms", c.id as string);
  return json({ data: c });
}
