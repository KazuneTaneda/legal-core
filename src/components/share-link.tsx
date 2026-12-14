"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";

/** 相談へのリンク。内容は含まれず、開いてもログインした本人(割当済みの弁護士・社内の権限者)にしか表示されない。 */
export function ShareLink({ path, lawyerName }: { path: string; lawyerName?: string }) {
  const [copied, setCopied] = useState(false);
  const url = typeof window === "undefined" ? path : `${window.location.origin}${path}`;
  const message = `${lawyerName ? `${lawyerName}先生\n` : ""}新しいご相談です。ログインのうえ、ご確認をお願いします。\n${url}`;
  async function copy() {
    try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000); }
    catch { window.prompt("このリンクをコピーしてください", url); }
  }
  return (
    <div className="space-y-2 rounded-md border bg-white p-3 text-sm">
      <p className="font-medium">この相談のリンクを送る</p>
      <p className="break-all rounded bg-neutral-100 p-2 text-xs text-neutral-700">{url}</p>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="outline" onClick={copy}>{copied ? "コピーしました" : "リンクをコピー"}</Button>
        <a className="inline-flex h-11 items-center rounded-md bg-emerald-600 px-4 text-white sm:h-9"
          href={`https://line.me/R/share?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener noreferrer">LINEで送る</a>
      </div>
      <p className="text-xs text-neutral-500">リンクには相談の内容は含まれません。開くにはログインが必要で、担当の弁護士本人にしか表示されません。</p>
    </div>
  );
}
