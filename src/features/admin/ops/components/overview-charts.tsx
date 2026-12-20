"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatINR } from "@/lib/format";

export interface DayPoint {
  key: string;
  label: string;
  value: number;
}

const axisTick = { fontSize: 11, fill: "var(--muted-foreground)" };

function ChartTooltip({ active, payload, label, money, unit }: { active?: boolean; payload?: { value: number }[]; label?: string; money?: boolean; unit?: string }) {
  if (!active || !payload?.length) return null;
  const v = Number(payload[0].value);
  return (
    <div className="rounded-lg border bg-popover px-2.5 py-1.5 text-xs shadow-md">
      <p className="text-muted-foreground">{label}</p>
      <p className="font-semibold tabular">{money ? formatINR(v) : `${v} ${unit ?? ""}`}</p>
    </div>
  );
}

/** Single-series daily bars (bookings or revenue). */
export function DailyBars({ data, money, unit, empty }: { data: DayPoint[]; money?: boolean; unit?: string; empty: string }) {
  const hasData = data.some((d) => d.value > 0);
  if (!hasData) return <p className="flex h-48 items-center justify-center rounded-lg border border-dashed text-sm text-muted-foreground">{empty}</p>;
  return (
    <div className="h-48 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 4, right: 4, bottom: 0, left: -8 }} barCategoryGap={2}>
          <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="0" />
          <XAxis dataKey="label" tick={axisTick} tickLine={false} axisLine={false} interval="preserveStartEnd" minTickGap={18} />
          <YAxis
            tick={axisTick}
            tickLine={false}
            axisLine={false}
            width={money ? 56 : 32}
            allowDecimals={false}
            tickFormatter={(v: number) => (money ? (v >= 1000 ? `₹${Math.round(v / 1000)}k` : `₹${v}`) : String(v))}
          />
          <Tooltip cursor={{ fill: "var(--muted)", opacity: 0.6 }} content={<ChartTooltip money={money} unit={unit} />} />
          <Bar dataKey="value" fill="var(--chart-1)" radius={[4, 4, 0, 0]} maxBarSize={22} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Horizontal bars, one per vehicle, single colour (identity is the label). */
export function TopVehicles({ data }: { data: { name: string; value: number }[] }) {
  if (data.length === 0) return <p className="flex h-48 items-center justify-center rounded-lg border border-dashed text-sm text-muted-foreground">No rentals in the last 90 days yet.</p>;
  return (
    <div className="w-full" style={{ height: Math.max(120, data.length * 34 + 16) }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 0, right: 24, bottom: 0, left: 0 }} barCategoryGap={8}>
          <XAxis type="number" hide allowDecimals={false} />
          <YAxis type="category" dataKey="name" tick={{ ...axisTick, fill: "var(--foreground)" }} tickLine={false} axisLine={false} width={130} />
          <Tooltip cursor={{ fill: "var(--muted)", opacity: 0.6 }} content={<ChartTooltip unit="bookings" />} />
          <Bar dataKey="value" fill="var(--chart-1)" radius={[0, 4, 4, 0]} maxBarSize={18} label={{ position: "right", fontSize: 11, fill: "var(--muted-foreground)" }} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
