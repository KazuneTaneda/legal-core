import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

// Vercel Cron(毎日)。CRON_SECRET による認証必須。
// 期限の N日前(alerts.days_before)に、通知対象者へ通知履歴(アプリ内)を記録する。重複は一意制約で防止。
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`)
    return new NextResponse("Unauthorized", { status: 401 });

  const admin = createAdminClient();
  const today = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10); // JST
  const { data: alerts } = await admin.from("alerts")
    .select("id, due_date, days_before, alert_recipients(user_id)").gte("due_date", today);
  let created = 0;
  for (const a of alerts ?? []) {
    const left = Math.round((Date.parse(a.due_date) - Date.parse(today)) / 86400000);
    // 取りこぼし防止: 該当日を過ぎていて未通知のしきい値のうち、最小のものだけ通知
    const due = (a.days_before as number[]).filter((d) => left <= d).sort((x, y) => x - y)[0];
    if (due == null) continue;
    for (const r of a.alert_recipients ?? []) {
      const { error } = await admin.from("alert_notifications").insert({ alert_id: a.id, user_id: r.user_id, days_before: due });
      if (!error) created++;
    }
  }
  return NextResponse.json({ checked: alerts?.length ?? 0, created });
}
