"use client";

import { Fragment, useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { StatusBadge } from "@/components/shared/status-badge";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { AuditLog } from "@/types/db";
import { ACTION_LABEL, ENTITY_LABEL } from "./constants";

export type AuditRow = AuditLog & { actor_name: string | null };

const IGNORED = new Set(["updated_at", "created_at"]);
const ROLE_LABEL: Record<string, string> = { super_admin: "Super admin", admin: "Admin", staff: "Staff", customer: "Customer", service_role: "System", system: "System", authenticated: "User", anon: "Public" };

function fmt(v: unknown): string {
  if (v === undefined) return "—";
  if (v === null) return "null";
  if (typeof v === "string") return v;
  return JSON.stringify(v, null, 2);
}

function same(a: unknown, b: unknown) {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** Short summary of what changed, e.g. "value, status" or a record name. */
function summary(r: AuditRow): string {
  const rec = (r.new_data ?? r.old_data ?? {}) as Record<string, unknown>;
  const name = rec.name ?? rec.title ?? rec.full_name ?? rec.reference ?? rec.code ?? rec.question ?? rec.customer_name ?? rec.registration_number ?? rec.key ?? rec.permission;
  if (r.action === "update" && r.old_data && r.new_data) {
    const keys = Object.keys(r.new_data).filter((k) => !IGNORED.has(k) && !same(r.old_data![k], r.new_data![k]));
    const label = keys.slice(0, 4).join(", ") + (keys.length > 4 ? ` +${keys.length - 4}` : "");
    return name ? `${String(name)} · ${label}` : label;
  }
  return name ? String(name) : "";
}

function Diff({ row }: { row: AuditRow }) {
  const [all, setAll] = useState(row.action !== "update");
  const oldD = (row.old_data ?? {}) as Record<string, unknown>;
  const newD = (row.new_data ?? {}) as Record<string, unknown>;
  const keys = [...new Set([...Object.keys(oldD), ...Object.keys(newD)])].sort();
  const changed = new Set(keys.filter((k) => !same(oldD[k], newD[k])));
  const shown = all ? keys : keys.filter((k) => changed.has(k) && !IGNORED.has(k));
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>
          {row.action === "update" ? `${[...changed].filter((k) => !IGNORED.has(k)).length} field(s) changed` : row.action === "insert" ? "New record" : "Deleted record"}
          {row.entity_id && <> · id <code className="font-mono">{row.entity_id}</code></>}
        </span>
        {row.action === "update" && (
          <button type="button" className="text-primary hover:underline" onClick={() => setAll(!all)}>
            {all ? "Show changed fields only" : "Show all fields"}
          </button>
        )}
      </div>
      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full min-w-[36rem] text-xs">
          <thead className="bg-muted/60 text-muted-foreground">
            <tr>
              <th className="w-44 px-3 py-1.5 text-left font-medium">Field</th>
              {row.action !== "insert" && <th className="px-3 py-1.5 text-left font-medium">Before</th>}
              {row.action !== "delete" && <th className="px-3 py-1.5 text-left font-medium">After</th>}
            </tr>
          </thead>
          <tbody className="divide-y">
            {shown.map((k) => {
              const hl = row.action === "update" && changed.has(k);
              return (
                <tr key={k} className={cn(hl && "bg-gold/10")}>
                  <td className={cn("px-3 py-1.5 align-top font-mono", hl && "font-semibold")}>{k}</td>
                  {row.action !== "insert" && (
                    <td className={cn("max-w-xs px-3 py-1.5 align-top font-mono break-words whitespace-pre-wrap", hl && "text-red-700 line-through decoration-red-400/60 dark:text-red-300")}>{fmt(oldD[k])}</td>
                  )}
                  {row.action !== "delete" && <td className={cn("max-w-xs px-3 py-1.5 align-top font-mono break-words whitespace-pre-wrap", hl && "text-emerald-800 dark:text-emerald-300")}>{fmt(newD[k])}</td>}
                </tr>
              );
            })}
            {shown.length === 0 && (
              <tr>
                <td colSpan={3} className="px-3 py-3 text-center text-muted-foreground">
                  No field differences.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function ActionBadge({ action }: { action: string }) {
  return (
    <StatusBadge tone={action === "insert" ? "success" : action === "delete" ? "danger" : "info"} dot={false}>
      {ACTION_LABEL[action] ?? action}
    </StatusBadge>
  );
}

function Actor({ r }: { r: AuditRow }) {
  return (
    <span>
      <span className="font-medium">{r.actor_name ?? (r.actor_id ? "Unknown user" : "System")}</span>
      {r.actor_role && <span className="text-muted-foreground"> · {ROLE_LABEL[r.actor_role] ?? r.actor_role}</span>}
    </span>
  );
}

export function AuditList({ rows }: { rows: AuditRow[] }) {
  const [open, setOpen] = useState<number | null>(null);
  const toggle = (id: number) => setOpen((o) => (o === id ? null : id));
  return (
    <>
      {/* Desktop table */}
      <div className="hidden overflow-hidden rounded-xl border bg-card md:block">
        <table className="w-full text-sm">
          <thead className="border-b bg-muted/40 text-xs text-muted-foreground">
            <tr>
              <th className="w-8" />
              <th className="px-3 py-2 text-left font-medium">Time</th>
              <th className="px-3 py-2 text-left font-medium">Changed by</th>
              <th className="px-3 py-2 text-left font-medium">Action</th>
              <th className="px-3 py-2 text-left font-medium">Record</th>
              <th className="px-3 py-2 text-left font-medium">Details</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((r) => (
              <Fragment key={r.id}>
                <tr className={cn("cursor-pointer hover:bg-muted/40", open === r.id && "bg-muted/40")} onClick={() => toggle(r.id)}>
                  <td className="pl-3">
                    <button type="button" aria-expanded={open === r.id} aria-label="Show changes" className="flex items-center text-muted-foreground" onClick={(e) => { e.stopPropagation(); toggle(r.id); }}>
                      {open === r.id ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}
                    </button>
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap tabular">{formatDateTime(r.created_at)}</td>
                  <td className="px-3 py-2"><Actor r={r} /></td>
                  <td className="px-3 py-2"><ActionBadge action={r.action} /></td>
                  <td className="px-3 py-2">
                    {ENTITY_LABEL[r.entity] ?? r.entity}
                    {r.entity_id && <span className="block max-w-[11rem] truncate font-mono text-[11px] text-muted-foreground">{r.entity_id}</span>}
                  </td>
                  <td className="max-w-md truncate px-3 py-2 text-muted-foreground">{summary(r)}</td>
                </tr>
                {open === r.id && (
                  <tr>
                    <td colSpan={6} className="bg-muted/20 px-4 py-3">
                      <Diff row={r} />
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile cards */}
      <ul className="space-y-2 md:hidden">
        {rows.map((r) => (
          <li key={r.id} className="rounded-xl border bg-card">
            <button type="button" className="w-full space-y-1.5 p-3 text-left" aria-expanded={open === r.id} onClick={() => toggle(r.id)}>
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium">{ENTITY_LABEL[r.entity] ?? r.entity}</span>
                <ActionBadge action={r.action} />
              </div>
              {summary(r) && <p className="truncate text-xs text-muted-foreground">{summary(r)}</p>}
              <p className="text-xs"><Actor r={r} /> · <span className="text-muted-foreground">{formatDateTime(r.created_at)}</span></p>
            </button>
            {open === r.id && (
              <div className="border-t p-3">
                <Diff row={r} />
              </div>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}
