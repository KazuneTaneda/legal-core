"use client";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { fieldCls, ROLES } from "@/lib/utils";
import { inviteMember, resetMemberPassword, type PwResult } from "./actions";

function Result({ r }: { r: PwResult }) {
  if (!r) return null;
  if (!r.ok) return <p className="text-sm text-red-600">{r.error}</p>;
  return (
    <div className="space-y-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm">
      <p className="font-semibold">一時パスワード(この画面を閉じると二度と表示されません)</p>
      <p className="break-all">ログインID: <b>{r.email}</b></p>
      <div className="flex flex-wrap items-center gap-2">
        <code className="rounded bg-white px-2 py-1 text-base">{r.password}</code>
        <Button type="button" variant="outline" className="h-9 px-3 text-xs" onClick={() => navigator.clipboard?.writeText(r.password)}>コピー</Button>
      </div>
      <p className="text-xs text-amber-900">本人に安全な方法(口頭・個別チャット等)で伝えてください。初回ログイン時にパスワードの変更が求められます。</p>
    </div>
  );
}

export function InviteForm({ departments }: { departments: { id: string; name: string }[] }) {
  const [state, action, pending] = useActionState(inviteMember, null);
  return (
    <form action={action} className="space-y-3 text-sm">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1"><span className="font-medium">メールアドレス *</span><input name="email" type="email" required className={fieldCls} /></label>
        <label className="space-y-1"><span className="font-medium">氏名 *</span><input name="name" required className={fieldCls} /></label>
        <label className="space-y-1"><span className="font-medium">役割</span>
          <select name="role" defaultValue="member" className={fieldCls}>{ROLES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}</select></label>
        <label className="space-y-1"><span className="font-medium">所属部署</span>
          <select name="department_id" defaultValue="" className={fieldCls}><option value="">(未設定)</option>{departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></label>
      </div>
      <Button type="submit" disabled={pending}>{pending ? "作成中…" : "招待する"}</Button>
      <Result r={state} />
    </form>
  );
}

export function ResetPassword({ id }: { id: string }) {
  const [state, action, pending] = useActionState(resetMemberPassword.bind(null, id), null);
  return (
    <form action={action} className="space-y-2">
      <Button variant="outline" type="submit" disabled={pending} className="h-9 px-3 text-xs"
        onClick={(e) => { if (!confirm("パスワードをリセットしますか?(現在のパスワードは使えなくなります)")) e.preventDefault(); }}>
        {pending ? "処理中…" : "パスワードをリセット"}
      </Button>
      <Result r={state} />
    </form>
  );
}
