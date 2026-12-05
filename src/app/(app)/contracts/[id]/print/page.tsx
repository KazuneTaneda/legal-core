import { notFound } from "next/navigation";
import { requireUser } from "@/lib/session";
import { loadFileText } from "@/lib/filetext";

export const dynamic = "force-dynamic";

// ブラウザの「印刷 > PDFに保存」でPDF出力する用の整形ページ
export default async function PrintPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await requireUser();
  const { data: c } = await supabase.from("contracts").select("title").eq("id", id).single();
  const { data: f } = await supabase.from("contract_files").select("id").eq("contract_id", id)
    .in("kind", ["draft", "imported"]).order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (!c || !f) notFound();
  const text = await loadFileText(supabase, f.id);
  return (
    <article className="mx-auto max-w-3xl bg-white p-8 print:p-0">
      <h1 className="mb-6 text-2xl font-bold">{c.title}</h1>
      <pre className="whitespace-pre-wrap font-sans text-sm leading-7">{text}</pre>
      <p className="mt-8 text-xs text-neutral-500 print:hidden">ブラウザの印刷(Ctrl/Cmd+P)→「PDFに保存」で出力できます。</p>
    </article>
  );
}
