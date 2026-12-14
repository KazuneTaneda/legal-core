"use client";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";

type State = { ok: boolean; message: string } | null;

/** メール通知ボタン。失敗してもエラー画面にせず、その場にメッセージを表示する。 */
export function NotifyForm({ action, label }: { action: (prev: State, fd: FormData) => Promise<State>; label: string }) {
  const [state, formAction, pending] = useActionState(action, null);
  return (
    <form action={formAction} className="flex flex-wrap items-center gap-3 text-sm">
      <Button type="submit" disabled={pending}>{pending ? "送信中…" : label}</Button>
      <span className="text-xs text-neutral-500">「相談が届いています」とログインURLだけを送ります(相談内容は載りません)。押したときだけ送信されます。</span>
      {state && <p className={`w-full text-sm ${state.ok ? "text-green-700" : "text-red-700"}`}>{state.message}</p>}
    </form>
  );
}
