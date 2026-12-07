"use client";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { changePassword } from "./actions";

export function PasswordForm() {
  const [state, action, pending] = useActionState(changePassword, null);
  return (
    <form action={action} className="space-y-3">
      <Input type="password" name="password" placeholder="新しいパスワード(10文字以上)" autoComplete="new-password" required minLength={10} />
      <Input type="password" name="confirm" placeholder="新しいパスワード(確認)" autoComplete="new-password" required minLength={10} />
      {state?.error && <p className="text-sm text-red-600">{state.error}</p>}
      <Button type="submit" disabled={pending} className="w-full">{pending ? "変更中…" : "パスワードを変更"}</Button>
    </form>
  );
}
