import Link from "next/link";
import { requireUser, isLegal } from "@/lib/session";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { fieldCls } from "@/lib/utils";
import { createTemplate } from "./actions";

export const dynamic = "force-dynamic";

export default async function TemplatesPage() {
  const { supabase, profile } = await requireUser();
  const { data: templates } = await supabase.from("templates").select("id, name, contract_type, version, variables, created_at")
    .order("name").order("version", { ascending: false });
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">標準契約書テンプレート</h1>
      <Card>
        <ul className="divide-y text-sm">
          {(templates ?? []).map((t) => (
            <li key={t.id} className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between sm:py-2">
              <span>{t.name} <span className="text-neutral-500">v{t.version}・{t.contract_type}・変数 {Array.isArray(t.variables) ? t.variables.length : 0}個</span></span>
              <Link className="text-blue-700 underline" href={`/contracts/draft?template=${t.id}`}>このテンプレートで作成</Link>
            </li>
          ))}
          {!templates?.length && <li className="py-2 text-neutral-500">テンプレートがありません</li>}
        </ul>
      </Card>
      {isLegal(profile.role) ? (
        <Card className="space-y-3">
          <h2 className="font-semibold">テンプレートを追加(同名は新バージョンになります)</h2>
          <form action={createTemplate} className="space-y-3 text-sm">
            <input name="name" required placeholder="名称" className={fieldCls} />
            <input name="contract_type" required placeholder="契約類型" className={fieldCls} />
            <textarea name="body" rows={10} placeholder="本文。差し込み箇所は {{契約相手}} のように記述" className={fieldCls} />
            <input type="file" name="file" accept=".docx,.pdf,.txt" />
            <div><Button type="submit">保存</Button></div>
          </form>
        </Card>
      ) : <p className="text-sm text-neutral-500">テンプレートの追加は法務・管理者のみ可能です。</p>}
    </div>
  );
}
