import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Nav } from "@/components/nav";
import { createClient } from "@/lib/supabase/server";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  let isAdmin = false;
  let isLawyer = false;
  let isLegalUser = false;
  if (user) {
    const { data: p } = await supabase.from("profiles").select("role").eq("id", user.id).single();
    isAdmin = p?.role === "admin";
    isLawyer = p?.role === "lawyer";
    isLegalUser = p?.role === "legal";
  }
  return (
    <div className="min-h-screen bg-neutral-50">
      <header className="print:hidden sticky top-0 z-10 space-y-1 border-b bg-white px-4 pt-3 pb-2 sm:flex sm:items-center sm:justify-between sm:space-y-0 sm:px-6">
        <div className="flex items-center justify-between gap-3 sm:order-2">
          <span className="text-sm font-semibold sm:hidden">AI法務</span>
          <div className="flex items-center gap-3">
            <Link href="/account/password" className="text-xs text-neutral-600 underline sm:text-sm">パスワード変更</Link>
            <form action="/auth/signout" method="post">
              <Button variant="outline" type="submit" className="h-9 px-3 text-xs sm:text-sm">ログアウト</Button>
            </form>
          </div>
        </div>
        <Nav isAdmin={isAdmin} isLawyer={isLawyer} isLegalUser={isLegalUser} />
      </header>
      <main className="mx-auto max-w-6xl p-4 sm:p-6">{children}</main>
      <footer className="px-4 pb-6 text-center text-xs text-neutral-500 sm:px-6">
        AIによる評価は法的な最終判断ではありません。
      </footer>
    </div>
  );
}
