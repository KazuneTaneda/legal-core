import { redirect } from "next/navigation";
import { requireUser } from "@/lib/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { fieldCls, ROLES } from "@/lib/utils";
import { updateMember, addDepartment } from "./actions";
import { InviteForm, ResetPassword } from "./forms";

export const dynamic = "force-dynamic";

export default async function MembersPage() {
  const { user, profile } = await requireUser();
  if (profile.role !== "admin") redirect("/contracts");
  const admin = createAdminClient();
  const [{ data: profiles }, { data: departments }, { data: list }] = await Promise.all([
    admin.from("profiles").select("id, display_name, role, department_id, active, created_at").order("created_at"),
    admin.from("departments").select("id, name").order("name"),
    admin.auth.admin.listUsers({ perPage: 1000 }),
  ]);
  const info = new Map((list?.users ?? []).map((u) => [u.id, { email: u.email ?? "", last: u.last_sign_in_at }]));

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">メンバー管理</h1>

      <Card className="space-y-3">
        <h2 className="font-semibold">メンバーを招待</h2>
        <p className="text-xs text-neutral-500">一時パスワードが自動で作られ、画面に一度だけ表示されます。本人は初回ログイン時にパスワードを変更します。</p>
        <InviteForm departments={departments ?? []} />
      </Card>

      <Card className="space-y-3">
        <h2 className="font-semibold">メンバー一覧({profiles?.length ?? 0}人)</h2>
        <ul className="divide-y">
          {(profiles ?? []).map((p) => {
            const i = info.get(p.id);
            return (
              <li key={p.id} className={`space-y-2 py-3 ${p.active ? "" : "opacity-60"}`}>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{p.display_name}</span>
                  {p.id === user.id && <Badge>あなた</Badge>}
                  {!p.active && <Badge>無効</Badge>}
                </div>
                <p className="break-all text-xs text-neutral-500">{i?.email}・最終ログイン: {i?.last ? new Date(i.last).toLocaleString("ja-JP") : "まだありません"}</p>
                <form action={updateMember.bind(null, p.id)} className="flex flex-col gap-2 text-sm sm:flex-row sm:flex-wrap sm:items-center">
                  <select name="role" defaultValue={p.role} className={fieldCls + " sm:max-w-[9rem]"}>{ROLES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}</select>
                  <select name="department_id" defaultValue={p.department_id ?? ""} className={fieldCls + " sm:max-w-[14rem]"}>
                    <option value="">(部署なし)</option>{(departments ?? []).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                  </select>
                  <label className="flex items-center gap-2"><input type="checkbox" name="active" defaultChecked={p.active} />有効</label>
                  <Button variant="outline" type="submit">更新</Button>
                </form>
                {p.id !== user.id && <ResetPassword id={p.id} />}
              </li>
            );
          })}
        </ul>
      </Card>

      <Card className="space-y-3">
        <h2 className="font-semibold">部署</h2>
        <p className="text-xs text-neutral-500">同じ部署のメンバーは、お互いの契約・相談を閲覧できます(法務・管理者は全件閲覧可)。</p>
        <ul className="text-sm">{(departments ?? []).map((d) => <li key={d.id}>{d.name}</li>)}{!departments?.length && <li className="text-neutral-500">未登録</li>}</ul>
        <form action={addDepartment} className="flex flex-col gap-2 sm:flex-row">
          <input name="name" required placeholder="部署名(例: 営業部)" className={fieldCls + " sm:max-w-xs"} />
          <Button variant="outline" type="submit">追加</Button>
        </form>
      </Card>
    </div>
  );
}
