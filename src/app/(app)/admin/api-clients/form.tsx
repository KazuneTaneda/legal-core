"use client";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { fieldCls } from "@/lib/utils";
import { createApiClient } from "./actions";

export function ApiClientForm() {
  const [state, action, pending] = useActionState(createApiClient, null);
  return (
    <form action={action} className="space-y-3 text-sm">
      <input name="name" required placeholder="利用システム名(例: SFA)" className={fieldCls} />
      <label className="mr-4"><input type="checkbox" name="scopes" value="contracts:read" defaultChecked /> 読み取り</label>
      <label><input type="checkbox" name="scopes" value="contracts:write" /> 書き込み</label>
      <div><Button type="submit" disabled={pending}>{pending ? "発行中…" : "発行"}</Button></div>
      {state && !state.ok && <p className="text-red-600">{state.error}</p>}
      {state?.ok && (
        <div className="space-y-1 rounded-md border border-amber-300 bg-amber-50 p-3">
          <p className="font-semibold">APIキー(この画面を閉じると二度と表示されません)</p>
          <code className="block break-all rounded bg-white p-2">{state.key}</code>
        </div>
      )}
    </form>
  );
}
