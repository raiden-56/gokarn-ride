import Link from "next/link";
import { ChevronLeft, ChevronRight, History } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/admin/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { buttonVariants } from "@/components/ui/button";
import { addDaysToKey, zonedDateTime } from "@/lib/time";
import { cn } from "@/lib/utils";
import { AuditFilters, type AuditFilterValues } from "@/features/admin/audit/audit-filters";
import { AuditList, type AuditRow } from "@/features/admin/audit/audit-list";
import { ACTIONS, AUDIT_PRESETS, AUDITED_ENTITIES } from "@/features/admin/audit/constants";
import type { AuditLog } from "@/types/db";

export const metadata = { title: "Audit logs" };

const PAGE_SIZE = 30;
const KEY = /^\d{4}-\d{2}-\d{2}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function AuditPage({ searchParams }: PageProps<"/admin/audit">) {
  await requireRole("super_admin", "/admin/audit");
  const sp = await searchParams;
  const s = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string).trim() : "");
  const values: AuditFilterValues = {
    preset: AUDIT_PRESETS[s("preset")] ? s("preset") : "",
    entity: AUDITED_ENTITIES.some((e) => e.key === s("entity")) ? s("entity") : "",
    action: (ACTIONS as readonly string[]).includes(s("action")) ? s("action") : "",
    actor: s("actor") === "system" || UUID.test(s("actor")) ? s("actor") : "",
    from: KEY.test(s("from")) ? s("from") : "",
    to: KEY.test(s("to")) ? s("to") : "",
    q: s("q").slice(0, 80),
  };
  const page = Math.max(1, Math.min(10_000, Number.parseInt(s("page") || "1", 10) || 1));

  const supabase = await createClient();
  let query = supabase.from("audit_logs").select("*", { count: "exact" });
  if (values.entity) query = query.eq("entity", values.entity);
  else if (values.preset) query = query.in("entity", AUDIT_PRESETS[values.preset].entities);
  if (values.action) query = query.eq("action", values.action);
  if (values.actor === "system") query = query.is("actor_id", null);
  else if (values.actor) query = query.eq("actor_id", values.actor);
  if (values.from) query = query.gte("created_at", zonedDateTime(values.from, "00:00").toISOString());
  if (values.to) query = query.lt("created_at", zonedDateTime(addDaysToKey(values.to, 1), "00:00").toISOString());
  if (values.q) query = query.eq("entity_id", values.q);
  const from = (page - 1) * PAGE_SIZE;
  const [{ data, count, error }, { data: people }] = await Promise.all([
    query.order("created_at", { ascending: false }).order("id", { ascending: false }).range(from, from + PAGE_SIZE - 1),
    supabase.from("profiles").select("id, full_name, email").in("role", ["super_admin", "admin", "staff"]).order("full_name"),
  ]);

  const names = new Map(((people ?? []) as { id: string; full_name: string; email: string | null }[]).map((p) => [p.id, p.full_name || p.email || "Unnamed"]));
  // Actors who are no longer staff (e.g. customers) still need a name.
  const missing = [...new Set(((data ?? []) as AuditLog[]).map((r) => r.actor_id).filter((id): id is string => !!id && !names.has(id)))];
  if (missing.length) {
    const { data: extra } = await supabase.from("profiles").select("id, full_name, email").in("id", missing);
    for (const p of (extra ?? []) as { id: string; full_name: string; email: string | null }[]) names.set(p.id, p.full_name || p.email || "Unnamed");
  }
  const rows: AuditRow[] = ((data ?? []) as AuditLog[]).map((r) => ({ ...r, actor_name: r.actor_id ? (names.get(r.actor_id) ?? null) : null }));
  const total = count ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const link = (p: number) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(values)) if (v) q.set(k, v);
    if (p > 1) q.set("page", String(p));
    return q.size ? `/admin/audit?${q.toString()}` : "/admin/audit";
  };

  return (
    <>
      <PageHeader
        title="Audit logs"
        description="Every change to settings, pricing, fleet, payments, accounts and content — who did it, when, and exactly what changed. Logs are written by the database and cannot be edited."
      />
      <AuditFilters values={values} actors={[...names.entries()].filter(([id]) => (people ?? []).some((p: { id: string }) => p.id === id)).map(([id, name]) => ({ id, name }))} />
      {error ? (
        <p className="rounded-xl border border-destructive/40 bg-destructive/5 p-4 text-sm text-destructive">Could not load audit logs: {error.message}</p>
      ) : rows.length === 0 ? (
        <EmptyState icon={History} title="No matching changes" description="Try a wider date range or clear the filters." />
      ) : (
        <>
          <p className="mb-2 text-xs text-muted-foreground">
            {total.toLocaleString("en-IN")} change{total === 1 ? "" : "s"} · page {page} of {pages} · click a row to see what changed
          </p>
          <AuditList rows={rows} />
          <nav className="mt-4 flex items-center justify-between" aria-label="Pagination">
            <Link href={link(page - 1)} aria-disabled={page <= 1} className={cn(buttonVariants({ variant: "outline" }), page <= 1 && "pointer-events-none opacity-50")}>
              <ChevronLeft /> Newer
            </Link>
            <span className="text-xs text-muted-foreground tabular">
              {from + 1}–{Math.min(from + PAGE_SIZE, total)} of {total.toLocaleString("en-IN")}
            </span>
            <Link href={link(page + 1)} aria-disabled={page >= pages} className={cn(buttonVariants({ variant: "outline" }), page >= pages && "pointer-events-none opacity-50")}>
              Older <ChevronRight />
            </Link>
          </nav>
        </>
      )}
    </>
  );
}
