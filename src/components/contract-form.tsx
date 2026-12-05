import { fieldCls, BUSINESS_UNITS } from "@/lib/utils";

type C = Partial<Record<string, string | number | boolean | null>>;

export function ContractFields({ c = {} }: { c?: C }) {
  const L = ({ label, children }: { label: string; children: React.ReactNode }) => (
    <label className="block space-y-1 text-sm"><span className="font-medium">{label}</span>{children}</label>
  );
  const v = (k: string) => (c[k] == null ? "" : String(c[k]));
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <L label="件名 *"><input name="title" required defaultValue={v("title")} className={fieldCls} /></L>
      <L label="契約類型 *"><input name="contract_type" required defaultValue={v("contract_type")} placeholder="業務委託 / NDA / 売買 など" className={fieldCls} /></L>
      <L label="部門種別 *">
        <select name="business_unit" required defaultValue={v("business_unit")} className={fieldCls}>
          <option value="" disabled>選択してください</option>
          {BUSINESS_UNITS.map((u) => <option key={u.value} value={u.value}>{u.label}</option>)}
        </select>
      </L>
      <L label="契約相手"><input name="counterparty" defaultValue={v("counterparty")} className={fieldCls} /></L>
      <L label="契約金額(円)"><input name="amount" type="number" min="0" step="1" defaultValue={v("amount")} className={fieldCls} /></L>
      <L label="締結日"><input name="signed_on" type="date" defaultValue={v("signed_on")} className={fieldCls} /></L>
      <L label="契約開始日"><input name="start_date" type="date" defaultValue={v("start_date")} className={fieldCls} /></L>
      <L label="契約終了日"><input name="end_date" type="date" defaultValue={v("end_date")} className={fieldCls} /></L>
      <L label="解約通知期限"><input name="cancel_notice_deadline" type="date" defaultValue={v("cancel_notice_deadline")} className={fieldCls} /></L>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="auto_renew" defaultChecked={c.auto_renew === true} />自動更新あり</label>
    </div>
  );
}
