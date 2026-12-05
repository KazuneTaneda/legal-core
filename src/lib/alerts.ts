import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

/** 契約の日付項目から標準アラート(満了/解約通知期限/自動更新)を同期する。任意期限(custom)は触らない。 */
export async function syncContractAlerts(supabase: SupabaseClient, contractId: string) {
  const { data: c } = await supabase.from("contracts")
    .select("id, end_date, cancel_notice_deadline, auto_renew, owner_id, created_by").eq("id", contractId).single();
  if (!c) return;
  await supabase.from("alerts").delete().eq("contract_id", contractId).in("kind", ["expiry", "cancel_notice", "auto_renew"]);
  const rows: { contract_id: string; kind: string; due_date: string; label: string }[] = [];
  if (c.end_date) rows.push({ contract_id: c.id, kind: c.auto_renew ? "auto_renew" : "expiry", due_date: c.end_date,
    label: c.auto_renew ? "自動更新日" : "契約満了" });
  if (c.cancel_notice_deadline) rows.push({ contract_id: c.id, kind: "cancel_notice", due_date: c.cancel_notice_deadline, label: "解約通知期限" });
  if (!rows.length) return;
  const { data: alerts } = await supabase.from("alerts").insert(rows).select("id");
  const recipient = c.owner_id ?? c.created_by;
  if (alerts && recipient) {
    await supabase.from("alert_recipients").insert(alerts.map((a) => ({ alert_id: a.id, user_id: recipient })));
  }
}
