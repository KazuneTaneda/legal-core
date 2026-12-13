import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export const fieldCls =
  "w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-base outline-none focus:ring-2 focus:ring-neutral-400 sm:text-sm";

/** メンバーの役割 */
export const ROLES = [
  { value: "member", label: "一般" },
  { value: "manager", label: "管理職" },
  { value: "legal", label: "法務" },
  { value: "admin", label: "管理者" },
  { value: "lawyer", label: "弁護士(社外・割当された相談のみ)" },
] as const;

/** 契約の部門種別(プルダウンの選択肢と表示名) */
export const BUSINESS_UNITS = [
  { value: "recruit_consulting", label: "採用コンサルティング事業部" },
  { value: "consulting", label: "コンサルティング事業部" },
  { value: "placement", label: "人材紹介事業部" },
  { value: "other", label: "その他" },
] as const;
export const BUSINESS_UNIT_LABEL: Record<string, string> = Object.fromEntries(BUSINESS_UNITS.map((u) => [u.value, u.label]));

export const CONTRACT_STATUS_LABEL: Record<string, string> = {
  draft: "下書き", in_review: "レビュー中", pending_approval: "承認待ち", approved: "承認済み(送信対象)",
  sent: "CloudSign送信済み", signed: "締結済み", active: "有効", expired: "期間満了", terminated: "解約",
};
