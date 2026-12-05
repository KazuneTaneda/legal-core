"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { requireUser, isLegal } from "@/lib/session";
import { audit } from "@/lib/audit";
import { templateVariables } from "@/lib/docx";
import { extractText } from "@/lib/extract";

export async function createTemplate(formData: FormData) {
  const { supabase, user, profile } = await requireUser();
  if (!isLegal(profile.role)) throw new Error("テンプレート管理は法務・管理者のみです");
  const name = z.string().min(1).max(200).parse(formData.get("name"));
  const contract_type = z.string().min(1).max(100).parse(formData.get("contract_type"));
  let body = String(formData.get("body") ?? "");
  const f = formData.get("file");
  if (f instanceof File && f.size > 0) body = await extractText(f.name, Buffer.from(await f.arrayBuffer()));
  if (!body.trim()) throw new Error("本文を入力するか、Word/PDFを選択してください");
  const { data: prev } = await supabase.from("templates").select("version").eq("name", name)
    .order("version", { ascending: false }).limit(1).maybeSingle();
  const { data, error } = await supabase.from("templates").insert({
    name, contract_type, body, variables: templateVariables(body), version: (prev?.version ?? 0) + 1, created_by: user.id,
  }).select("id").single();
  if (error) throw new Error("保存に失敗しました");
  await audit({ action: "template.create", targetType: "template", targetId: data.id, actorId: user.id });
  revalidatePath("/templates");
}
