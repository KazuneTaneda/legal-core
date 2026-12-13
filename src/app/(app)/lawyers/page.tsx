import { requireUser, isLegal } from "@/lib/session";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { fieldCls } from "@/lib/utils";
import { saveLawyer, setLawyerActive } from "./actions";

export const dynamic = "force-dynamic";

type L = { id: string; firm_name: string; lawyer_name: string; address: string | null; phone: string | null; email: string | null; notes: string | null; active: boolean };

function Fields({ l, users }: { l?: Partial<L> & { user_id?: string | null }; users?: { id: string; display_name: string }[] }) {
  const f = (name: keyof L, label: string, req = false, type = "text") => (
    <label className="block space-y-1 text-sm"><span className="font-medium">{label}{req && " *"}</span>
      <input name={name} type={type} required={req} defaultValue={(l?.[name] as string) ?? ""} className={fieldCls} /></label>
  );
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {f("firm_name", "事務所名(社名)", true)}{f("lawyer_name", "弁護士氏名", true)}
      {f("address", "住所")}{f("phone", "電話番号", false, "tel")}
      {f("email", "メールアドレス", false, "email")}{f("notes", "備考")}
      {users && (
        <label className="block space-y-1 text-sm sm:col-span-2"><span className="font-medium">ログインアカウント(メンバー管理で「弁護士」として招待した人)</span>
          <select name="user_id" defaultValue={l?.user_id ?? ""} className={fieldCls}>
            <option value="">(紐づけなし)</option>
            {users.map((u) => <option key={u.id} value={u.id}>{u.display_name}</option>)}
          </select>
          <span className="text-xs text-neutral-500">紐づけると、その人はこの弁護士宛ての相談だけを閲覧・回答できます。</span></label>
      )}
    </div>
  );
}

export default async function LawyersPage() {
  const { supabase, profile } = await requireUser();
  const { data } = await supabase.from("advisory_lawyers").select("*").order("created_at");
  const lawyers = (data ?? []) as (L & { user_id: string | null })[];
  const { data: lawyerUsers } = await supabase.from("profiles").select("id, display_name").eq("role", "lawyer").eq("active", true);
  const editable = isLegal(profile.role);
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">当社顧問弁護士</h1>
      {lawyers.map((l) => (
        <Card key={l.id} className={`space-y-2 ${l.active ? "" : "opacity-60"}`}>
          {editable ? (
            <form action={saveLawyer.bind(null, l.id)} className="space-y-3">
              <Fields l={l} users={lawyerUsers ?? []} />
              <div className="flex gap-2"><Button type="submit">更新</Button></div>
            </form>
          ) : (
            <dl className="text-sm"><dt className="font-semibold">{l.firm_name}/{l.lawyer_name}</dt>
              <dd>{l.address}</dd><dd>TEL {l.phone}</dd><dd>{l.email}</dd></dl>
          )}
          {editable && <form action={setLawyerActive.bind(null, l.id, !l.active)}><Button variant="outline" type="submit">{l.active ? "無効化" : "有効化"}</Button></form>}
        </Card>
      ))}
      {!lawyers.length && <p className="text-sm text-neutral-500">顧問弁護士が未登録です。</p>}
      {editable && (
        <Card className="space-y-3">
          <h2 className="font-semibold">顧問弁護士を追加</h2>
          <form action={saveLawyer.bind(null, null)} className="space-y-3"><Fields users={lawyerUsers ?? []} /><Button type="submit">登録</Button></form>
        </Card>
      )}
    </div>
  );
}
