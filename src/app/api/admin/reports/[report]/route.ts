import type { NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { ROLE_RANK } from "@/lib/auth";
import { buildReportCsv, REPORT_KEYS, type ReportKey } from "@/features/admin/reports/export";
import { resolveRange, type Granularity } from "@/features/admin/reports/range";
import type { AppRole } from "@/types/db";

export const dynamic = "force-dynamic";

function text(status: number, body: string) {
  return new Response(body, { status, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
}

/** CSV export of an admin report. Requires an active admin or super admin session. */
export async function GET(request: NextRequest, ctx: RouteContext<"/api/admin/reports/[report]">) {
  const { report } = await ctx.params;
  if (!(REPORT_KEYS as readonly string[]).includes(report)) return text(404, "Unknown report.");

  // Verify the session server-side (signed JWT claims), then the role from the database.
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId) return text(401, "Please sign in.");
  const { data: profile } = await supabase.from("profiles").select("role, is_active").eq("id", userId).maybeSingle<{ role: AppRole; is_active: boolean }>();
  if (!profile || !profile.is_active || ROLE_RANK[profile.role] < ROLE_RANK.admin) return text(403, "You do not have permission to export reports.");

  const sp = request.nextUrl.searchParams;
  const range = resolveRange({ preset: sp.get("preset") ?? undefined, from: sp.get("from") ?? undefined, to: sp.get("to") ?? undefined });
  const g = sp.get("granularity");
  const granularity: Granularity = g === "weekly" || g === "monthly" ? g : "daily";

  try {
    const { csv, filename } = await buildReportCsv(supabase, report as ReportKey, range, granularity);
    return new Response(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename.replace(/[^\w.-]/g, "_")}"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    console.error("[reports/csv]", err);
    return text(500, "Could not build the report. Please try again.");
  }
}
