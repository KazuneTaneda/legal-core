import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-neutral-50">
      <header className="flex items-center justify-between border-b bg-white px-6 py-3">
        <nav className="flex gap-6 text-sm font-medium">
          <Link href="/contracts">契約台帳</Link>
        </nav>
        <form action="/auth/signout" method="post">
          <Button variant="outline" type="submit">ログアウト</Button>
        </form>
      </header>
      <main className="mx-auto max-w-6xl p-6">{children}</main>
      <footer className="px-6 pb-6 text-center text-xs text-neutral-500">
        AIによる評価は法的な最終判断ではありません。
      </footer>
    </div>
  );
}
