"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const ITEMS = [
  { href: "/contracts", label: "契約台帳" },
  { href: "/templates", label: "テンプレート" },
  { href: "/consultations", label: "弁護士相談" },
  { href: "/lawyers", label: "顧問弁護士" },
  { href: "/alerts", label: "アラート" },
];
const LEGAL_ITEMS = [{ href: "/minutes", label: "議事録" }];
const ADMIN_ITEMS = [
  { href: "/admin/members", label: "メンバー" },
  { href: "/admin/api-clients", label: "API" },
];

/** スマホでは横スクロールのタブ、PCでは通常のナビ。現在地をハイライト。 */
export function Nav({ isAdmin = false, isLawyer = false, isLegalUser = false }: { isAdmin?: boolean; isLawyer?: boolean; isLegalUser?: boolean }) {
  const path = usePathname();
  const items = isLawyer ? [{ href: "/consultations", label: "ご相談一覧" }, { href: "/archive", label: "過去の契約書" }] : isAdmin ? [...ITEMS, ...LEGAL_ITEMS, ...ADMIN_ITEMS] : isLegalUser ? [...ITEMS, ...LEGAL_ITEMS] : ITEMS;
  return (
    <nav className="-mx-4 flex gap-1 overflow-x-auto px-4 pb-1 text-sm font-medium [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden">
      {items.map((i) => {
        const active = path === i.href || path.startsWith(i.href + "/");
        return (
          <Link
            key={i.href}
            href={i.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "shrink-0 whitespace-nowrap rounded-full px-3 py-2",
              active ? "bg-neutral-900 text-white" : "text-neutral-700 hover:bg-neutral-100",
            )}
          >
            {i.label}
          </Link>
        );
      })}
    </nav>
  );
}
