import "server-only";
// DEMO MODE ONLY: Next.js entry points for the in-memory Supabase stand-in.
import type { SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { buildDemoClient } from "./client-core";
import { DEMO_SESSION_COOKIE, GUEST_USER_ID, decodeSession } from "./auth";
import type { DemoActor } from "./db";

export { demoFile } from "./client-core";

/** Acting as the visitor in the session cookie (RLS applies). Guests are read-only. */
export async function createDemoUserClient(): Promise<SupabaseClient> {
  const jar = await cookies();
  const s = decodeSession(jar.get(DEMO_SESSION_COOKIE)?.value);
  const actor: DemoActor = s ? { role: "authenticated", userId: s.sub, email: s.email, readOnly: s.sub === GUEST_USER_ID } : { role: "anon" };
  return buildDemoClient(actor, {
    async set(value, maxAge) {
      try {
        jar.set(DEMO_SESSION_COOKIE, value, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge });
      } catch {
        // Server Components cannot set cookies; sign-in only happens in actions.
      }
    },
    async clear() {
      try {
        jar.delete(DEMO_SESSION_COOKIE);
      } catch {
        // See above.
      }
    },
  });
}

/** Anonymous visitor (public content only). */
export function createDemoPublicClient(): SupabaseClient {
  return buildDemoClient({ role: "anon" });
}

/** Service role: bypasses RLS, only for validated server code. */
export function createDemoAdminClient(): SupabaseClient {
  return buildDemoClient({ role: "service_role" });
}
