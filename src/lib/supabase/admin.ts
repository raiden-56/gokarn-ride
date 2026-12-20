import "server-only";
import { createClient as createSupabaseClient, type SupabaseClient } from "@supabase/supabase-js";
import { publicEnv } from "@/lib/env";
import { serverEnv } from "@/lib/env.server";
import { isDemoMode } from "@/lib/demo/accounts";
import { createDemoAdminClient } from "@/lib/demo/client";

let client: SupabaseClient | null = null;

/**
 * Service-role client. Bypasses RLS — use ONLY in server code after the
 * request has been validated (public booking requests, quotes, lookups).
 * Never import this from a Client Component.
 */
export function createAdminClient(): SupabaseClient {
  if (isDemoMode) return createDemoAdminClient();
  if (!client) {
    const key = serverEnv().SUPABASE_SERVICE_ROLE_KEY;
    if (!key) throw new Error("Invalid server environment: SUPABASE_SERVICE_ROLE_KEY is required on the server");
    client = createSupabaseClient(publicEnv.NEXT_PUBLIC_SUPABASE_URL, key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return client;
}
