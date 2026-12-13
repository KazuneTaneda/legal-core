import { Button } from "@/components/ui/button";
import { fieldCls } from "@/lib/utils";

type Opt = { id: string; label: string };
export type MinuteValues = { held_on?: string; title?: string; body?: string | null; advisory_lawyer_id?: string | null; consultation_id?: string | null };

export function MinuteFields({ v, lawyers, consultations, submit }: { v?: MinuteValues; lawyers: Opt[]; consultations: Opt[]; submit: string }) {
  return (
    <div className="space-y-3 text-sm">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1"><span className="font-medium">開催日 *</span>
          <input type="date" name="held_on" required defaultValue={v?.held_on ?? new Date().toISOString().slice(0, 10)} className={fieldCls} /></label>
        <label className="space-y-1"><span className="font-medium">件名 *</span>
          <input name="title" required defaultValue={v?.title ?? ""} className={fieldCls} /></label>
        <label className="space-y-1"><span className="font-medium">相手方の顧問弁護士</span>
          <select name="advisory_lawyer_id" defaultValue={v?.advisory_lawyer_id ?? ""} className={fieldCls}>
            <option value="">(未選択)</option>{lawyers.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}</select></label>
        <label className="space-y-1"><span className="font-medium">関連する相談</span>
          <select name="consultation_id" defaultValue={v?.consultation_id ?? ""} className={fieldCls}>
            <option value="">(なし)</option>{consultations.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select></label>
      </div>
      <label className="block space-y-1"><span className="font-medium">議事内容・決定事項</span>
        <textarea name="body" rows={10} defaultValue={v?.body ?? ""} className={fieldCls} /></label>
      <label className="block space-y-1"><span className="font-medium">資料を添付(Word/PDF、複数可・1ファイル20MBまで)</span>
        <input type="file" name="files" multiple accept=".docx,.pdf" className="block" /></label>
      <Button type="submit">{submit}</Button>
    </div>
  );
}
