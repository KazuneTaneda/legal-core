"use server";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { audit } from "@/lib/audit";

export async function changePassword(_prev: { error: string } | null, formData: FormData) {
  const password = String(formData.get("password") ?? "");
  if (password.length < 10) return { error: "パスワードは10文字以上にしてください" };
  if (password !== String(formData.get("confirm") ?? "")) return { error: "確認用パスワードが一致しません" };
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { error } = await supabase.auth.updateUser({ password, data: { must_change_password: false } });
  if (error) return { error: /same|different/i.test(error.message) ? "現在と異なるパスワードを設定してください" : "変更に失敗しました。時間をおいて再度お試しください" };
  await audit({ action: "account.password_change", actorId: user.id });
  redirect("/contracts");
}
