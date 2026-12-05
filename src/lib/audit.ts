import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

/** 操作履歴。書き込みはサーバー(service_role)のみ。本文など機密内容は detail に入れない。 */
export async function audit(p: {
  action: string;
  targetType?: string;
  targetId?: string;
  actorId?: string;
  actorClient?: string;
  detail?: Record<string, unknown>;
}) {
  await createAdminClient().from("audit_logs").insert({
    action: p.action,
    target_type: p.targetType,
    target_id: p.targetId,
    actor_id: p.actorId,
    actor_client: p.actorClient,
    detail: p.detail,
  });
}
