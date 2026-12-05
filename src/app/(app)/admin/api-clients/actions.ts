"use server";
import { randomBytes, createHash } from "crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { audit } from "@/lib/audit";

export async function createApiClient(formData: FormData) {
  const { user, profile } = await requireUser();
  if (profile.role !== "admin") throw new Error("管理者のみ実行できます");
  const name = z.string().min(1).max(100).parse(formData.get("name"));
  const scopes = formData.getAll("scopes").map(String).filter((s) => ["contracts:read", "contracts:write"].includes(s));
  if (!scopes.length) throw new Error("スコープを選択してください");
  const key = "lc_" + randomBytes(24).toString("hex");
  const key_hash = createHash("sha256").update(key).digest("hex");
  const { error } = await createAdminClient().from("api_clients").insert({ name, key_hash, scopes });
  if (error) throw new Error("作成に失敗しました");
  await audit({ action: "apiclient.create", actorId: user.id, detail: { name, scopes } });
  // キーは一度だけ表示(DBにはハッシュのみ保存)
  redirect(`/admin/api-clients?key=${key}`);
}

export async function deactivateApiClient(id: string) {
  const { user, profile } = await requireUser();
  if (profile.role !== "admin") throw new Error("管理者のみ実行できます");
  await createAdminClient().from("api_clients").update({ active: false }).eq("id", id);
  await audit({ action: "apiclient.deactivate", actorId: user.id, targetId: id });
  revalidatePath("/admin/api-clients");
}
