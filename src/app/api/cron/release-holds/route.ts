import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { serverEnv } from "@/lib/env.server";

export const dynamic = "force-dynamic";

function authorised(header: string | null, secret: string | undefined): boolean {
  if (!secret || !header) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const given = Buffer.from(header);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

/**
 * Releases payment holds whose expiry has passed. Called by Vercel Cron
 * (vercel.json) with `Authorization: Bearer $CRON_SECRET`. Holds are also
 * released lazily whenever the admin panel loads or a booking is approved,
 * so this is a safety net rather than the only mechanism.
 */
export async function GET(request: Request) {
  if (!authorised(request.headers.get("authorization"), serverEnv().CRON_SECRET)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { data, error } = await createAdminClient().rpc("release_expired_holds");
  if (error) return NextResponse.json({ error: "Failed to release holds" }, { status: 500 });
  return NextResponse.json({ released: data ?? 0, at: new Date().toISOString() });
}
