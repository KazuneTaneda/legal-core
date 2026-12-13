import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireUser, isLegal } from "@/lib/session";
import { loadFileText } from "@/lib/filetext";
import { AI_DISCLAIMER } from "@/lib/ai/provider";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ContractFields } from "@/components/contract-form";
import { CONTRACT_STATUS_LABEL, fieldCls } from "@/lib/utils";
import {
  updateContract, setStatus, uploadContractFile, startReview, resolveFinding,
  addExternalLink, addCustomAlert, saveDraftVersion, setLawyerVisible,
} from "../actions";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

const KIND_LABEL: Record<string, string> = { draft: "下書き", imported: "取込", signed: "締結済み", evidence: "証跡", attachment: "添付" };
const KIND_JA: Record<string, string> = { risk: "リスク", missing_clause: "欠落条項", deviation: "標準との乖離" };
const SEV: Record<string, string> = { high: "bg-red-100 text-red-800", medium: "bg-amber-100 text-amber-800", low: "bg-neutral-100" };

export default async function ContractDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, profile } = await requireUser();
  const { data: c } = await createClient().then((s) => s.from("contracts").select("*").eq("id", id).single());
  if (!c) notFound();

  const [{ data: files }, { data: links }, { data: alerts }, { data: reviews }, { data: templates }, { data: people }, { data: consults }] =
    await Promise.all([
      supabase.from("contract_files").select("id, kind, file_name, version, created_at").eq("contract_id", id).order("created_at", { ascending: false }),
      supabase.from("contract_external_links").select("id, system_name, external_id").eq("contract_id", id),
      supabase.from("alerts").select("id, kind, label, due_date").eq("contract_id", id).order("due_date"),
      supabase.from("reviews").select("id, provider, summary, created_at, file_id, review_findings(id, kind, severity, clause_ref, quote, reason, suggestion, resolved)")
        .eq("contract_id", id).order("created_at", { ascending: false }),
      supabase.from("templates").select("id, name").order("name"),
      supabase.from("profiles").select("id, display_name").eq("active", true).order("display_name"),
      supabase.from("consultations").select("id, title, status").eq("contract_id", id).order("created_at", { ascending: false }),
    ]);

  const latestDraft = files?.find((f) => f.kind === "draft");
  const draftText = latestDraft ? await loadFileText(supabase, latestDraft.id).catch(() => "") : "";
  const reviewable = (files ?? []).filter((f) => ["draft", "imported", "attachment"].includes(f.kind));
  const canEdit = true; // 実際の可否はRLSが判定(更新不可なら保存時にエラー)

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs text-neutral-500">{c.contract_no}</p>
          <h1 className="break-words text-xl font-semibold">{c.title}</h1>
        </div>
        <Badge>{CONTRACT_STATUS_LABEL[c.status] ?? c.status}</Badge>
      </div>

      {isLegal(profile.role) && (
        <Card className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <span>社外弁護士への開示(閲覧のみ): <b>{c.lawyer_visible ? "開示中" : "非開示"}</b></span>
          <form action={setLawyerVisible.bind(null, id, !c.lawyer_visible)}><Button variant="outline" type="submit">{c.lawyer_visible ? "開示をやめる" : "弁護士に開示する"}</Button></form>
        </Card>
      )}
      <Card className="space-y-3">
        <h2 className="font-semibold">契約情報</h2>
        {canEdit && (
          <form action={updateContract.bind(null, id)} className="space-y-3">
            <ContractFields c={c} />
            <Button type="submit">保存</Button>
          </form>
        )}
      </Card>

      <Card className="space-y-3">
        <h2 className="font-semibold">社内承認・締結管理</h2>
        <p className="text-xs text-neutral-500">CloudSignとは手動連携です。送信・締結の状況はここで記録してください(送信対象の確定=「承認済み」)。</p>
        <form action={setStatus.bind(null, id)} className="flex flex-col gap-2 text-sm sm:flex-row sm:flex-wrap sm:items-end">
          <select name="status" defaultValue={c.status} className={fieldCls + " sm:max-w-xs"}>
            {Object.entries(CONTRACT_STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <label className="space-y-1"><span className="block text-xs">締結日(締結済みの場合)</span><input type="date" name="signed_on" className={fieldCls} /></label>
          <Button type="submit">ステータス更新</Button>
        </form>
      </Card>

      <Card className="space-y-3">
        <h2 className="font-semibold">ファイル・バージョン</h2>
        <ul className="divide-y text-sm">
          {(files ?? []).map((f) => (
            <li key={f.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2">
              <span className="min-w-0 break-all"><Badge className="mr-2">{KIND_LABEL[f.kind]}</Badge>{f.file_name} <span className="text-neutral-500">v{f.version}</span></span>
              <a className="text-blue-700 underline" href={`/files/${f.id}`}>ダウンロード</a>
            </li>
          ))}
          {!files?.length && <li className="py-2 text-neutral-500">ファイルがありません</li>}
        </ul>
        <form action={uploadContractFile.bind(null, id)} className="flex flex-col gap-2 text-sm sm:flex-row sm:flex-wrap sm:items-end">
          <select name="kind" className={fieldCls + " sm:max-w-[10rem]"}>
            <option value="imported">取込(Word/PDF)</option><option value="signed">締結済みPDF</option>
            <option value="evidence">証跡</option><option value="attachment">添付</option>
          </select>
          <input type="file" name="file" accept=".docx,.pdf,.txt" required />
          <Button type="submit">アップロード</Button>
        </form>
        <p className="text-xs text-neutral-500">同一内容のファイルは重複保存されません。</p>
        <Link className="text-sm text-blue-700 underline" href={`/contracts/${id}/print`} target="_blank">PDF出力用の印刷ページを開く(最新の下書き)</Link>
      </Card>

      {latestDraft && (
        <Card className="space-y-3">
          <h2 className="font-semibold">下書きを編集(新バージョンとして保存)</h2>
          <form action={saveDraftVersion.bind(null, id)} className="space-y-3">
            <textarea name="body" rows={14} defaultValue={draftText} className={fieldCls + " font-mono"} />
            <Button type="submit">新バージョンを保存(Word)</Button>
          </form>
        </Card>
      )}

      <Card className="space-y-3">
        <h2 className="font-semibold">AI契約書レビュー</h2>
        <p className="rounded-md bg-amber-50 p-2 text-xs text-amber-900">{AI_DISCLAIMER}</p>
        {reviewable.length > 0 ? (
          <form action={startReview.bind(null, id)} className="flex flex-col gap-2 text-sm sm:flex-row sm:flex-wrap sm:items-end">
            <label className="space-y-1"><span className="block text-xs">対象ファイル</span>
              <select name="file_id" className={fieldCls}>{reviewable.map((f) => <option key={f.id} value={f.id}>{f.file_name} v{f.version}</option>)}</select></label>
            <label className="space-y-1"><span className="block text-xs">比較する自社標準契約書(任意)</span>
              <select name="template_id" className={fieldCls}><option value="">(なし)</option>{(templates ?? []).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
            <Button type="submit">レビュー実行(30秒〜1分)</Button>
          </form>
        ) : <p className="text-sm text-neutral-500">レビューするファイルをアップロードしてください。</p>}
        <p className="text-xs text-neutral-500">本文は個人情報(メール・電話)をマスキングして外部AIへ送信されます。</p>

        {(reviews ?? []).map((r) => (
          <div key={r.id} className="space-y-2 rounded-lg border p-3">
            <p className="text-xs text-neutral-500">{new Date(r.created_at).toLocaleString("ja-JP")}・{r.provider}</p>
            <p className="text-sm">{r.summary}</p>
            <ul className="space-y-2">
              {[...(r.review_findings ?? [])].sort((a, b) => "hml".indexOf(a.severity[0]) - "hml".indexOf(b.severity[0])).map((f) => (
                <li key={f.id} className={`rounded-md border p-2 text-sm ${f.resolved ? "opacity-50" : ""}`}>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`rounded px-2 py-0.5 text-xs ${SEV[f.severity]}`}>{f.severity}</span>
                    <Badge>{KIND_JA[f.kind]}</Badge>
                    {f.clause_ref && <span className="text-xs text-neutral-600">{f.clause_ref}</span>}
                    <form className="ml-auto" action={resolveFinding.bind(null, id, f.id, !f.resolved)}>
                      <button className="text-xs underline">{f.resolved ? "未対応に戻す" : "対応済みにする"}</button>
                    </form>
                  </div>
                  {f.quote && <blockquote className="mt-1 break-words border-l-2 pl-2 text-neutral-700">「{f.quote}」</blockquote>}
                  <p className="mt-1">{f.reason}</p>
                  {f.suggestion && <p className="mt-1 rounded bg-green-50 p-2 text-green-900"><b>修正案:</b> {f.suggestion}</p>}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </Card>

      <Card className="space-y-3">
        <h2 className="font-semibold">外部システムID</h2>
        <ul className="text-sm">{(links ?? []).map((l) => <li key={l.id}>{l.system_name}: {l.external_id}</li>)}</ul>
        <form action={addExternalLink.bind(null, id)} className="flex flex-col gap-2 text-sm sm:flex-row sm:flex-wrap">
          <input name="system_name" required placeholder="システム名(例: sfa)" className={fieldCls + " sm:max-w-[12rem]"} />
          <input name="external_id" required placeholder="外部ID" className={fieldCls + " sm:max-w-[14rem]"} />
          <Button type="submit">紐づけ</Button>
        </form>
      </Card>

      <Card className="space-y-3">
        <h2 className="font-semibold">アラート</h2>
        <p className="text-xs text-neutral-500">満了・解約通知期限・自動更新は、契約情報の日付から自動で設定されます(90/30/7日前)。</p>
        <ul className="text-sm">{(alerts ?? []).map((a) => <li key={a.id}>{a.due_date}:{a.label}</li>)}</ul>
        <form action={addCustomAlert.bind(null, id)} className="flex flex-col gap-2 text-sm sm:flex-row sm:flex-wrap sm:items-end">
          <input name="label" required placeholder="内容(例: 価格改定協議)" className={fieldCls + " sm:max-w-[14rem]"} />
          <input name="due_date" type="date" required className={fieldCls + " sm:max-w-[10rem]"} />
          <select name="recipients" multiple className={fieldCls + " sm:max-w-[14rem]"} title="通知対象(複数選択可・未選択は自分)">
            {(people ?? []).map((p) => <option key={p.id} value={p.id}>{p.display_name}</option>)}
          </select>
          <Button type="submit">任意期限を追加</Button>
        </form>
      </Card>

      <Card className="space-y-2">
        <h2 className="font-semibold">関連する弁護士相談</h2>
        <ul className="text-sm">{(consults ?? []).map((k) => <li key={k.id}><Link className="text-blue-700 underline" href={`/consultations/${k.id}`}>{k.title}</Link>({k.status})</li>)}</ul>
        <Link className="text-sm text-blue-700 underline" href={`/consultations?contract=${id}`}>この契約で相談を作成</Link>
        {isLegal(profile.role) && null}
      </Card>
    </div>
  );
}
