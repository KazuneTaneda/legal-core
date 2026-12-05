import "server-only";
import { createHash } from "crypto";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { audit } from "@/lib/audit";

export type ApiScope = "contracts:read" | "contracts:write";
export const json = (data: unknown, status = 200) => NextResponse.json(data, { status });
export const err = (message: string, status: number) => NextResponse.json({ error: message }, { status });

/** Bearer APIキー認証。キーはSHA-256ハッシュで照合し、スコープを確認する。 */
export async function authenticate(req: Request, scope: ApiScope) {
  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return { error: err("認証が必要です", 401) } as const;
  const hash = createHash("sha256").update(token).digest("hex");
  const { data: client } = await createAdminClient().from("api_clients")
    .select("id, name, scopes, active").eq("key_hash", hash).maybeSingle();
  if (!client || !client.active) return { error: err("認証に失敗しました", 401) } as const;
  if (!client.scopes.includes(scope)) return { error: err("権限がありません", 403) } as const;
  return { client } as const;
}

export const auditApi = (client: string, action: string, targetId?: string, detail?: Record<string, unknown>) =>
  audit({ action, targetType: "contract", targetId, actorClient: client, detail });

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** UUID または 契約ID(C-2026-xxxx)で契約を取得 */
export async function findContract(idOrNo: string, columns = "*") {
  const q = createAdminClient().from("contracts").select(columns);
  const { data } = await (UUID.test(idOrNo) ? q.eq("id", idOrNo) : q.eq("contract_no", idOrNo)).maybeSingle();
  return data as unknown as Record<string, unknown> | null;
}

export const PUBLIC_COLUMNS =
  "id, contract_no, title, contract_type, business_unit, counterparty, amount, currency, signed_on, start_date, end_date, auto_renew, cancel_notice_deadline, department_id, owner_id, status, created_at, updated_at";
