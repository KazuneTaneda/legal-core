import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { Card } from "@/components/ui/card";
import { PasswordForm } from "./form";

export const dynamic = "force-dynamic";

// requireUser は使わない(初回変更が必要なユーザーがここへ誘導されるため、ループを避ける)
export default async function PasswordPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const forced = user.user_metadata?.must_change_password === true;
  return (
    <Card className="mx-auto max-w-md space-y-3">
      <h1 className="text-lg font-semibold">パスワードの変更</h1>
      {forced && <p className="rounded-md bg-amber-50 p-2 text-sm text-amber-900">初回ログインです。安全のため、ご自身のパスワードに変更してください。</p>}
      <PasswordForm />
    </Card>
  );
}
