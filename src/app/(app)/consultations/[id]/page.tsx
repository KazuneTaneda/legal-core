import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser, isLawyer } from "@/lib/session";
import { AI_DISCLAIMER } from "@/lib/ai/provider";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ShareLink } from "@/components/share-link";
import { NotifyForm } from "@/components/notify-form";
import { mailConfigured } from "@/lib/mail";
import { fieldCls } from "@/lib/utils";
import { PRIORITY_LABEL } from "@/lib/review";
import { addLawyerAnswer, addEntry, aiSummarize, setConsultationStatus, updateConsultationInfo, uploadConsultationFile, generateRequest, saveRequestVersion, notifyLawyerByEmail } from "../actions";

export const dynamic = "force-dynamic";
export const maxDuration = 120;
type FileItem = { id: string; file_name: string; created_at: string; uploader: unknown };
const uploaderOf = (f: FileItem) => (Array.isArray(f.uploader) ? f.uploader[0] : f.uploader) as { display_name: string; role: string } | null;
function FileRow({ f }: { f: FileItem }) {
  const u = uploaderOf(f);
  return (
    <li className="flex flex-wrap justify-between gap-x-3 py-1.5">
      <span className="min-w-0 break-all">{f.file_name}
        <span className="block text-xs text-neutral-500">{u ? `${u.display_name}${u.role === "lawyer" ? "(弁護士)" : ""}が添付` : ""}・{new Date(f.created_at).toLocaleString("ja-JP")}</span></span>
      <a className="text-blue-700 underline" href={`/consultations-files/${f.id}`}>ダウンロード</a>
    </li>
  );
}
const K: Record<string, string> = { question: "相談", lawyer_answer: "弁護士回答", action: "対応・修正履歴", note: "メモ" };

export default async function ConsultationDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, profile } = await requireUser();
  const { data: c } = await supabase.from("consultations").select("*").eq("id", id).single();
  if (!c) notFound();
  if (isLawyer(profile.role)) return <LawyerView id={id} c={c} supabase={supabase} />;
  const { data: entries } = await supabase.from("consultation_entries").select("*").eq("consultation_id", id).order("created_at");
  const [{ data: cfiles }, { data: requests }, { data: contractList }, { data: templateList }, { data: lawyerList }] = await Promise.all([
    supabase.from("consultation_files").select("id, file_name, created_at, uploaded_by").eq("consultation_id", id).order("created_at"),
    supabase.from("lawyer_requests").select("id, version, body, ai_generated, created_at").eq("consultation_id", id).order("version", { ascending: false }),
    supabase.from("contracts").select("id, contract_no, title").order("created_at", { ascending: false }).limit(300),
    supabase.from("templates").select("id, name").order("name"),
    supabase.from("advisory_lawyers").select("id, firm_name, lawyer_name").eq("active", true).order("created_at"),
  ]);
  const latest = requests?.[0];
  const upIds = [...new Set((cfiles ?? []).map((f) => f.uploaded_by).filter(Boolean))] as string[];
  const { data: ups } = upIds.length ? await supabase.from("profiles").select("id, display_name, role").in("id", upIds) : { data: [] as { id: string; display_name: string; role: string }[] };
  const upMap = new Map((ups ?? []).map((u) => [u.id, u]));
  const withUp = (cfiles ?? []).map((f) => ({ ...f, uploader: upMap.get(f.uploaded_by ?? "") ?? null }));
  const { data: contract } = c.contract_id
    ? await supabase.from("contracts").select("id, title, contract_no").eq("id", c.contract_id).single()
    : { data: null };

  const { data: lawyer } = c.advisory_lawyer_id
    ? await supabase.from("advisory_lawyers").select("firm_name, lawyer_name, address, phone, email").eq("id", c.advisory_lawyer_id).single()
    : { data: null };

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">{c.title}</h1>
      {lawyer && (
        <p className="rounded-md bg-neutral-100 p-3 text-sm">相談先: {lawyer.firm_name}/{lawyer.lawyer_name}
          {lawyer.phone && `・TEL ${lawyer.phone}`}{lawyer.email && `・${lawyer.email}`}{lawyer.address && `・${lawyer.address}`}</p>
      )}
      <ShareLink path={`/consultations/${id}`} lawyerName={lawyer?.lawyer_name} />
      {lawyer?.email && (mailConfigured()
        ? <NotifyForm action={notifyLawyerByEmail.bind(null, id)} label={`${lawyer.lawyer_name}先生にメールで通知する`} />
        : <p className="text-xs text-neutral-500">メールでの通知は、送信設定(管理者作業)が済むと使えます。いまは上の「LINEで送る」をお使いください。</p>)}
      {contract && <p className="text-sm">関連契約: <Link className="text-blue-700 underline" href={`/contracts/${contract.id}`}>{contract.contract_no} {contract.title}</Link>(契約書はこちらから参照・添付確認)</p>}
      <Card className="space-y-3">
        <h2 className="font-semibold">相談の設定・添付資料</h2>
        <form action={updateConsultationInfo.bind(null, id)} className="space-y-3 text-sm">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1"><span className="font-medium">対象の契約</span>
              <select name="contract_id" defaultValue={c.contract_id ?? ""} className={fieldCls}>
                <option value="">(紐づけなし)</option>
                {(contractList ?? []).map((k) => <option key={k.id} value={k.id}>{k.contract_no} {k.title}</option>)}
              </select></label>
            <label className="space-y-1"><span className="font-medium">対象のひな形</span>
              <select name="template_id" defaultValue={c.template_id ?? ""} className={fieldCls}>
                <option value="">(なし)</option>
                {(templateList ?? []).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select></label>
            <label className="space-y-1"><span className="font-medium">相談先の顧問弁護士</span>
              <select name="advisory_lawyer_id" defaultValue={c.advisory_lawyer_id ?? ""} className={fieldCls}>
                <option value="">(未選択)</option>
                {(lawyerList ?? []).map((l) => <option key={l.id} value={l.id}>{l.firm_name}/{l.lawyer_name}</option>)}
              </select></label>
            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1"><span className="font-medium">優先度</span>
                <select name="priority" defaultValue={c.priority} className={fieldCls}>
                  {Object.entries(PRIORITY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select></label>
              <label className="space-y-1"><span className="font-medium">希望回答期限</span><input type="date" name="desired_deadline" defaultValue={c.desired_deadline ?? ""} className={fieldCls} /></label>
            </div>
          </div>
          <label className="block space-y-1"><span className="font-medium">懸念点・弁護士に確認したいこと</span>
            <textarea name="concerns" rows={5} defaultValue={c.concerns ?? ""} className={fieldCls} /></label>
          <Button type="submit">設定を保存</Button>
        </form>
        <div className="space-y-2 border-t pt-3 text-sm">
          <h3 className="font-medium">添付資料(この相談に直接添付したもの)</h3>
          <ul>
            {withUp.map((f) => <FileRow key={f.id} f={f} />)}
            {!cfiles?.length && <li className="text-neutral-500">なし</li>}
          </ul>
          <form action={uploadConsultationFile.bind(null, id)} className="flex flex-wrap items-center gap-2">
            <input type="file" name="files" multiple required accept=".docx,.pdf,.txt" />
            <Button variant="outline" type="submit">追加</Button>
          </form>
          <p className="text-xs text-neutral-500">同一内容のファイルは重複保存されません。契約に紐づけた契約書の本文も、依頼書の材料になります。</p>
        </div>
      </Card>

      <Card className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">弁護士向け依頼書</h2>
          <form action={generateRequest.bind(null, id)}><Button type="submit">AIで依頼書を作成(30秒〜1分)</Button></form>
        </div>
        <p className="rounded-md bg-amber-50 p-2 text-xs text-amber-900">
          契約書本文・添付資料・ひな形・AIレビューの指摘を材料に、下書きを作ります。{AI_DISCLAIMER}
          個人情報(メール・電話)は伏せて外部AIへ送信されます。<b>この画面から弁護士へ自動送信はしません。</b>内容を確認し、Wordをダウンロードして、ご自身で送付してください。
        </p>
        {latest ? (
          <form action={saveRequestVersion.bind(null, id)} className="space-y-2">
            <p className="text-xs text-neutral-500">v{latest.version}({latest.ai_generated ? "AI下書き" : "編集済み"})・{new Date(latest.created_at).toLocaleString("ja-JP")}</p>
            <textarea name="body" rows={22} defaultValue={latest.body} className={fieldCls + " font-mono text-xs"} />
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <Button type="submit">編集内容を新バージョンとして保存</Button>
              <a className="text-blue-700 underline" href={`/consultations/${id}/request/${latest.id}`}>Wordでダウンロード(v{latest.version})</a>
            </div>
          </form>
        ) : <p className="text-sm text-neutral-500">まだ作成されていません。</p>}
        {(requests?.length ?? 0) > 1 && (
          <details className="text-sm"><summary className="cursor-pointer">過去のバージョン</summary>
            <ul className="mt-1">{requests!.slice(1).map((r) => <li key={r.id}>v{r.version}・{new Date(r.created_at).toLocaleString("ja-JP")}・<a className="text-blue-700 underline" href={`/consultations/${id}/request/${r.id}`}>Word</a></li>)}</ul>
          </details>
        )}
      </Card>

      <Card className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold">AIによる相談内容の整理</h2>
          <form action={aiSummarize.bind(null, id)}><Button variant="outline" type="submit">AIで整理(個人情報はマスキング)</Button></form></div>
        <p className="text-xs text-amber-900">{AI_DISCLAIMER}</p>
        {c.ai_summary ? <pre className="whitespace-pre-wrap font-sans text-sm">{c.ai_summary}</pre> : <p className="text-sm text-neutral-500">未実行</p>}
      </Card>
      <Card className="space-y-3">
        <h2 className="font-semibold">経過</h2>
        {withUp.some((f) => uploaderOf(f)?.role === "lawyer") && (
          <div className="rounded-md bg-emerald-50 p-3 text-sm">
            <p className="mb-1 font-medium">弁護士が添付した資料</p>
            <ul>{withUp.filter((f) => uploaderOf(f)?.role === "lawyer").map((f) => <FileRow key={f.id} f={f} />)}</ul>
          </div>
        )}
        <ul className="space-y-3 text-sm">
          {(entries ?? []).map((e) => (
            <li key={e.id} className="rounded-md border p-3">
              <div className="mb-1 flex items-center gap-2"><Badge>{K[e.kind]}</Badge>{e.lawyer_name && <span>{e.lawyer_name}</span>}<span className="text-xs text-neutral-500">{new Date(e.created_at).toLocaleString("ja-JP")}</span></div>
              <p className="whitespace-pre-wrap">{e.body}</p>
            </li>
          ))}
        </ul>
        <form action={addEntry.bind(null, id)} className="space-y-2 text-sm">
          <div className="flex flex-col gap-2 sm:flex-row">
            <select name="kind" className={fieldCls + " sm:max-w-[11rem]"}>
              <option value="lawyer_answer">弁護士回答を記録</option><option value="action">対応・修正を記録</option><option value="note">メモ</option><option value="question">追加の質問</option>
            </select>
            <input name="lawyer_name" placeholder="弁護士名(回答の場合)" className={fieldCls} />
          </div>
          <textarea name="body" required rows={4} className={fieldCls} />
          <Button type="submit">記録</Button>
        </form>
        <div className="flex flex-wrap gap-2 text-sm">
          <form action={setConsultationStatus.bind(null, id, "closed")}><Button variant="outline" type="submit">完了にする</Button></form>
          <form action={setConsultationStatus.bind(null, id, "open")}><Button variant="outline" type="submit">対応中に戻す</Button></form>
        </div>
      </Card>
    </div>
  );
}

type Sb = Awaited<ReturnType<typeof requireUser>>["supabase"];
const PRI = PRIORITY_LABEL as Record<string, string>;

/** 社外弁護士向けの閲覧専用ビュー(依頼内容・資料の確認と、回答の記入のみ) */
async function LawyerView({ id, c, supabase }: { id: string; c: { title: string; body: string; concerns: string | null; priority: string; desired_deadline: string | null; contract_id: string | null; status: string }; supabase: Sb }) {
  const [{ data: entries }, { data: cfiles }, { data: requests }] = await Promise.all([
    supabase.from("consultation_entries").select("id, kind, body, lawyer_name, created_at").eq("consultation_id", id).order("created_at"),
    supabase.from("consultation_files").select("id, file_name").eq("consultation_id", id).order("created_at"),
    supabase.from("lawyer_requests").select("id, version, body, created_at").eq("consultation_id", id).order("version", { ascending: false }).limit(1),
  ]);
  const { data: contract } = c.contract_id ? await supabase.from("contracts").select("id, title, contract_no").eq("id", c.contract_id).maybeSingle() : { data: null };
  const { data: cfs } = contract ? await supabase.from("contract_files").select("id, file_name, kind").eq("contract_id", contract.id).order("created_at") : { data: null };
  const req = requests?.[0];
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">{c.title}</h1>
      <p className="text-sm text-neutral-600">優先度: {PRI[c.priority] ?? c.priority}{c.desired_deadline && `・希望回答期限: ${c.desired_deadline}`}</p>
      <Card className="space-y-2 text-sm">
        <h2 className="font-semibold">ご相談内容</h2>
        <p className="whitespace-pre-wrap">{c.body}</p>
        {c.concerns && (<><h3 className="pt-2 font-medium">懸念点・確認したいこと</h3><p className="whitespace-pre-wrap">{c.concerns}</p></>)}
      </Card>
      {req && (
        <Card className="space-y-2 text-sm">
          <h2 className="font-semibold">ご依頼書(v{req.version})</h2>
          <pre className="whitespace-pre-wrap font-sans">{req.body}</pre>
          <a className="text-blue-700 underline" href={`/consultations/${id}/request/${req.id}`}>Wordでダウンロード</a>
        </Card>
      )}
      <Card className="space-y-2 text-sm">
        <h2 className="font-semibold">資料</h2>
        <ul>
          {contract && (cfs ?? []).map((f) => <li key={f.id} className="flex flex-wrap justify-between gap-x-3 py-1.5"><span className="min-w-0 break-all">契約書: {contract.title}({f.file_name})</span><a className="text-blue-700 underline" href={`/files/${f.id}`}>ダウンロード</a></li>)}
          {(cfiles ?? []).map((f) => <li key={f.id} className="flex flex-wrap justify-between gap-x-3 py-1.5"><span className="min-w-0 break-all">{f.file_name}</span><a className="text-blue-700 underline" href={`/consultations-files/${f.id}`}>ダウンロード</a></li>)}
          {!cfiles?.length && !cfs?.length && <li className="text-neutral-500">なし</li>}
        </ul>
      </Card>
      <Card className="space-y-3">
        <h2 className="font-semibold">経過・回答</h2>
        <ul className="space-y-3 text-sm">
          {(entries ?? []).map((e) => (
            <li key={e.id} className="rounded-md border p-3">
              <div className="mb-1 flex items-center gap-2"><Badge>{K[e.kind]}</Badge>{e.lawyer_name && <span>{e.lawyer_name}</span>}<span className="text-xs text-neutral-500">{new Date(e.created_at).toLocaleString("ja-JP")}</span></div>
              <p className="whitespace-pre-wrap">{e.body}</p>
            </li>
          ))}
        </ul>
        <form action={addLawyerAnswer.bind(null, id)} className="space-y-2 text-sm">
          <textarea name="body" required rows={6} placeholder="回答・ご意見を入力" className={fieldCls} />
          <label className="block space-y-1"><span className="font-medium">資料を添付(Word/PDF、複数可・1ファイル20MBまで)</span>
            <input type="file" name="files" multiple accept=".docx,.pdf" className="block" /></label>
          <Button type="submit">回答を送信</Button>
        </form>
      </Card>
    </div>
  );
}
