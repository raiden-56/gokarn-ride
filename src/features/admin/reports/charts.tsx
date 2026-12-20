"use client";

// Report charts (recharts 3). Two series at most per chart (validated pair:
// chart-1 green with chart-2 gold or chart-3 coral), one y-axis, a legend,
// hover tooltips and a table view for every chart.

import { useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Download, Table2, BarChart3 } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Granularity } from "./range";

export interface RevenuePoint {
  key: string;
  label: string;
  payments: number;
  refunds: number;
  net: number;
  depositsCollected: number;
  depositsRefunded: number;
}

const compactINR = (v: number) => {
  const a = Math.abs(v);
  if (a >= 100000) return `₹${(v / 100000).toFixed(a >= 1000000 ? 0 : 1)}L`;
  if (a >= 1000) return `₹${(v / 1000).toFixed(a >= 10000 ? 0 : 1)}k`;
  return `₹${v}`;
};

function Legend({ items }: { items: { label: string; color: string }[] }) {
  return (
    <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
      {items.map((i) => (
        <li key={i.label} className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-[3px]" style={{ background: i.color }} aria-hidden />
          {i.label}
        </li>
      ))}
    </ul>
  );
}

function ViewToggle({ table, onChange }: { table: boolean; onChange: (t: boolean) => void }) {
  return (
    <div className="inline-flex rounded-lg bg-muted p-0.5" role="group" aria-label="View">
      <button type="button" onClick={() => onChange(false)} aria-pressed={!table} className={cn("inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs", !table ? "bg-background shadow-sm" : "text-muted-foreground")}>
        <BarChart3 className="size-3.5" /> Chart
      </button>
      <button type="button" onClick={() => onChange(true)} aria-pressed={table} className={cn("inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs", table ? "bg-background shadow-sm" : "text-muted-foreground")}>
        <Table2 className="size-3.5" /> Table
      </button>
    </div>
  );
}

export function CsvLink({ href, label = "CSV" }: { href: string; label?: string }) {
  return (
    <a href={href} download className={buttonVariants({ variant: "outline", size: "sm" })}>
      <Download /> {label}
    </a>
  );
}

function ChartTooltip({ active, payload, label, money }: { active?: boolean; payload?: readonly { name?: unknown; value?: unknown; color?: string }[]; label?: unknown; money?: boolean }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border bg-popover px-3 py-2 text-xs shadow-md">
      <p className="mb-1 font-medium">{String(label ?? "")}</p>
      {payload.map((p) => (
        <p key={String(p.name)} className="flex items-center justify-between gap-4">
          <span className="inline-flex items-center gap-1.5 text-muted-foreground">
            <span className="size-2 rounded-[2px]" style={{ background: p.color }} /> {String(p.name)}
          </span>
          <span className="tabular font-medium">{money ? formatINR(Number(p.value)) : String(p.value)}</span>
        </p>
      ))}
    </div>
  );
}

export function RevenueChart({ data, csvBase }: { data: Record<Granularity, RevenuePoint[]>; csvBase: string }) {
  const [gran, setGran] = useState<Granularity>(data.daily.length > 62 ? "monthly" : data.daily.length > 14 ? "weekly" : "daily");
  const [table, setTable] = useState(false);
  const rows = data[gran];
  const hasRefunds = rows.some((r) => r.refunds > 0);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-lg bg-muted p-0.5" role="group" aria-label="Group by">
          {(["daily", "weekly", "monthly"] as const).map((g) => (
            <button
              key={g}
              type="button"
              aria-pressed={gran === g}
              onClick={() => setGran(g)}
              className={cn("rounded-md px-2.5 py-1 text-xs capitalize", gran === g ? "bg-background font-medium shadow-sm" : "text-muted-foreground")}
            >
              {g}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <ViewToggle table={table} onChange={setTable} />
          <CsvLink href={`${csvBase.replace("/revenue?", "/revenue?granularity=" + gran + "&")}`} />
        </div>
      </div>
      {table ? (
        <div className="max-h-80 overflow-auto rounded-lg border" data-lenis-prevent>
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-muted text-xs text-muted-foreground">
              <tr>
                <th className="px-3 py-2 text-left font-medium">Period</th>
                <th className="px-3 py-2 text-right font-medium">Payments</th>
                <th className="px-3 py-2 text-right font-medium">Refunds</th>
                <th className="px-3 py-2 text-right font-medium">Net</th>
                <th className="hidden px-3 py-2 text-right font-medium sm:table-cell">Deposits in</th>
                <th className="hidden px-3 py-2 text-right font-medium sm:table-cell">Deposits out</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {rows.map((r) => (
                <tr key={r.key}>
                  <td className="px-3 py-1.5">{r.label}</td>
                  <td className="px-3 py-1.5 text-right tabular">{formatINR(r.payments)}</td>
                  <td className="px-3 py-1.5 text-right tabular">{r.refunds ? `− ${formatINR(r.refunds)}` : "—"}</td>
                  <td className="px-3 py-1.5 text-right font-medium tabular">{formatINR(r.net)}</td>
                  <td className="hidden px-3 py-1.5 text-right tabular sm:table-cell">{formatINR(r.depositsCollected)}</td>
                  <td className="hidden px-3 py-1.5 text-right tabular sm:table-cell">{formatINR(r.depositsRefunded)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <>
          <Legend items={[{ label: "Net revenue (verified payments − refunds)", color: "var(--chart-1)" }, ...(hasRefunds ? [{ label: "Refunds", color: "var(--chart-3)" }] : [])]} />
          <div className="h-64 w-full sm:h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={rows} margin={{ top: 8, right: 4, bottom: 0, left: 0 }} barGap={2}>
                <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 3" />
                <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} minTickGap={12} />
                <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} tickFormatter={compactINR} width={52} />
                <Tooltip cursor={{ fill: "var(--muted)", opacity: 0.6 }} content={(p) => <ChartTooltip {...p} money />} />
                <Bar dataKey="net" name="Net revenue" fill="var(--chart-1)" radius={[4, 4, 0, 0]} maxBarSize={36} />
                {hasRefunds && <Bar dataKey="refunds" name="Refunds" fill="var(--chart-3)" radius={[4, 4, 0, 0]} maxBarSize={36} />}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </>
      )}
    </div>
  );
}

export interface SeasonalPoint {
  month: string;
  label: string;
  requests: number;
  confirmed: number;
}

export function SeasonalChart({ data }: { data: SeasonalPoint[] }) {
  const [table, setTable] = useState(false);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Legend items={[{ label: "Requests", color: "var(--chart-2)" }, { label: "Confirmed or later", color: "var(--chart-1)" }]} />
        <ViewToggle table={table} onChange={setTable} />
      </div>
      {table ? (
        <table className="w-full text-sm">
          <thead className="text-xs text-muted-foreground">
            <tr className="border-b">
              <th className="py-2 text-left font-medium">Pickup month</th>
              <th className="py-2 text-right font-medium">Requests</th>
              <th className="py-2 text-right font-medium">Confirmed</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {data.map((r) => (
              <tr key={r.month}>
                <td className="py-1.5">{r.label}</td>
                <td className="py-1.5 text-right tabular">{r.requests}</td>
                <td className="py-1.5 text-right tabular">{r.confirmed}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className="h-60 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: 0 }} barGap={2}>
              <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 3" />
              <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} interval="preserveStartEnd" />
              <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} width={32} />
              <Tooltip cursor={{ fill: "var(--muted)", opacity: 0.6 }} content={(p) => <ChartTooltip {...p} />} />
              <Bar dataKey="requests" name="Requests" fill="var(--chart-2)" radius={[4, 4, 0, 0]} maxBarSize={22} />
              <Bar dataKey="confirmed" name="Confirmed" fill="var(--chart-1)" radius={[4, 4, 0, 0]} maxBarSize={22} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}

/** Horizontal percentage meter (utilisation, conversion). Value and label are always printed. */
export function Meter({ label, value, hint, pct }: { label: React.ReactNode; value: React.ReactNode; hint?: React.ReactNode; pct: number }) {
  const w = Math.max(0, Math.min(1, pct)) * 100;
  return (
    <div className="space-y-1">
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="min-w-0 truncate">{label}</span>
        <span className="shrink-0 font-medium tabular">{value}</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-muted" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(w)}>
        <div className="h-full rounded-full bg-[var(--chart-1)]" style={{ width: `${w}%` }} />
      </div>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}
