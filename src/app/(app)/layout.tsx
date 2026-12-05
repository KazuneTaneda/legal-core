import { Button } from "@/components/ui/button";
import { Nav } from "@/components/nav";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-neutral-50">
      <header className="print:hidden sticky top-0 z-10 space-y-1 border-b bg-white px-4 pt-3 pb-2 sm:flex sm:items-center sm:justify-between sm:space-y-0 sm:px-6">
        <div className="flex items-center justify-between sm:order-2">
          <span className="text-sm font-semibold sm:hidden">AI法務</span>
          <form action="/auth/signout" method="post">
            <Button variant="outline" type="submit" className="h-9 px-3 text-xs sm:text-sm">ログアウト</Button>
          </form>
        </div>
        <Nav />
      </header>
      <main className="mx-auto max-w-6xl p-4 sm:p-6">{children}</main>
      <footer className="px-4 pb-6 text-center text-xs text-neutral-500 sm:px-6">
        AIによる評価は法的な最終判断ではありません。
      </footer>
    </div>
  );
}
