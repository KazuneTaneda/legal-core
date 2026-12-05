import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/server";
import { fieldCls, BUSINESS_UNITS } from "@/lib/utils";
import { templateVariables } from "@/lib/docx";
import { createDraftContract } from "../actions";

export const dynamic = "force-dynamic";

export default async function DraftPage({ searchParams }: { searchParams: Promise<{ template?: string }> }) {
  const { template } = await searchParams;
  const supabase = await createClient();
  const { data: templates } = await supabase.from("templates").select("id, name, contract_type, body").order("name");
  const selected = templates?.find((t) => t.id === template);
  const vars = selected ? templateVariables(selected.body) : [];

  return (
    <div className="space-y-4">
      <Card className="space-y-3">
        <h1 className="text-lg font-semibold">契約書を新規作成</h1>
        <form className="flex items-end gap-2 text-sm">
          <label className="flex-1 space-y-1"><span className="font-medium">標準テンプレート</span>
            <select name="template" defaultValue={template ?? ""} className={fieldCls}>
              <option value="">(使わない)</option>
              {(templates ?? []).map((t) => <option key={t.id} value={t.id}>{t.name}({t.contract_type})</option>)}
            </select>
          </label>
          <Button variant="outline" type="submit">選択</Button>
        </form>
      </Card>

      {selected && (
        <Card className="space-y-3">
          <h2 className="font-semibold">テンプレートへ条件を差し込んで作成</h2>
          <form action={createDraftContract} className="space-y-3">
            <input type="hidden" name="mode" value="template" />
            <input type="hidden" name="template_id" value={selected.id} />
            <input type="hidden" name="contract_type" value={selected.contract_type} />
            <label className="block space-y-1 text-sm"><span className="font-medium">件名 *</span><input name="title" required className={fieldCls} defaultValue={selected.name} /></label>
            <label className="block space-y-1 text-sm"><span className="font-medium">部門種別 *</span>
              <select name="business_unit" required defaultValue="" className={fieldCls}>
                <option value="" disabled>選択してください</option>
                {BUSINESS_UNITS.map((u) => <option key={u.value} value={u.value}>{u.label}</option>)}
              </select></label>
            <label className="block space-y-1 text-sm"><span className="font-medium">契約相手</span><input name="counterparty" className={fieldCls} /></label>
            {vars.map((v) => (
              <label key={v} className="block space-y-1 text-sm"><span className="font-medium">{v}</span><input name={`var_${v}`} className={fieldCls} /></label>
            ))}
            <Button type="submit">Wordで作成</Button>
          </form>
        </Card>
      )}

      <Card className="space-y-3">
        <h2 className="font-semibold">AIでドラフト生成</h2>
        <p className="text-xs text-neutral-500">入力した条件は、個人情報(メール・電話)をマスキングして外部AIへ送信されます。生成物は草案であり、法務確認が必要です。</p>
        <form action={createDraftContract} className="space-y-3">
          <input type="hidden" name="mode" value="ai" />
          {selected && <input type="hidden" name="template_id" value={selected.id} />}
          <label className="block space-y-1 text-sm"><span className="font-medium">件名 *</span><input name="title" required className={fieldCls} /></label>
          <label className="block space-y-1 text-sm"><span className="font-medium">契約類型 *</span><input name="contract_type" required defaultValue={selected?.contract_type} className={fieldCls} /></label>
          <label className="block space-y-1 text-sm"><span className="font-medium">部門種別 *</span>
            <select name="business_unit" required defaultValue="" className={fieldCls}>
              <option value="" disabled>選択してください</option>
              {BUSINESS_UNITS.map((u) => <option key={u.value} value={u.value}>{u.label}</option>)}
            </select></label>
            <label className="block space-y-1 text-sm"><span className="font-medium">契約相手</span><input name="counterparty" className={fieldCls} /></label>
          <label className="block space-y-1 text-sm"><span className="font-medium">契約条件(金額・期間・支払条件・特約など)</span>
            <textarea name="conditions" rows={6} className={fieldCls} placeholder="例: 業務委託、期間6か月、月額50万円、成果物の著作権は委託者に帰属…" /></label>
          <Button type="submit">AIで生成して作成</Button>
        </form>
      </Card>
    </div>
  );
}
