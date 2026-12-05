import "server-only";
import { createClient } from "@supabase/supabase-js";

/** サーバー専用。RLSをバイパスするため、API層で必ず権限確認してから使う。 */
export function createAdminClient() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false },
  });
}
