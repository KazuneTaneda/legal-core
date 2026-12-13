import "server-only";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type Role = "admin" | "legal" | "manager" | "member" | "lawyer";

/** ログイン必須。未ログイン/無効ユーザーは /login へ。 */
export async function requireUser() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  if (user.user_metadata?.must_change_password === true) redirect("/account/password");
  const { data: profile } = await supabase
    .from("profiles")
    .select("id, display_name, role, department_id, active")
    .eq("id", user.id)
    .single();
  if (!profile || !profile.active) redirect("/login");
  return { supabase, user, profile: profile as typeof profile & { role: Role } };
}

export const isLawyer = (role: Role) => role === "lawyer";
export const isLegal = (role: Role) => role === "admin" || role === "legal";
