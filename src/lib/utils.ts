import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export const fieldCls =
  "w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-neutral-400";

export const CONTRACT_STATUS_LABEL: Record<string, string> = {
  draft: "下書き", in_review: "レビュー中", pending_approval: "承認待ち", approved: "承認済み(送信対象)",
  sent: "CloudSign送信済み", signed: "締結済み", active: "有効", expired: "期間満了", terminated: "解約",
};
