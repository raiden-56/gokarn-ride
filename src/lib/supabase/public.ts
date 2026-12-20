import "server-only";
import { createClient as createSupabaseClient, type SupabaseClient } from "@supabase/supabase-js";
import { publicEnv } from "@/lib/env";
import { isDemoMode } from "@/lib/demo/accounts";
import { createDemoPublicClient } from "@/lib/demo/client";

let client: SupabaseClient | null = null;

/** Anonymous, cookie-less client for public content (RLS: published rows only). Allows static rendering / ISR. */
export function createPublicClient(): SupabaseClient {
  if (isDemoMode) return createDemoPublicClient();
  if (!client) {
    client = createSupabaseClient(publicEnv.NEXT_PUBLIC_SUPABASE_URL, publicEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return client;
}
