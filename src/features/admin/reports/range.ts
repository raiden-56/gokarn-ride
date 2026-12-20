// Report date ranges. Every range is a set of whole business days in IST:
// [start of fromKey, start of the day after toKey).

import { addDaysToKey, daysBetweenKeys, todayKey, zonedDateTime } from "@/lib/time";
import { formatDateKey } from "@/lib/format";

export const PRESETS = [
  { key: "today", label: "Today" },
  { key: "7d", label: "Last 7 days" },
  { key: "month", label: "This month" },
  { key: "last_month", label: "Last month" },
  { key: "custom", label: "Custom" },
] as const;
export type Preset = (typeof PRESETS)[number]["key"];

export interface ReportRange {
  preset: Preset;
  fromKey: string;
  toKey: string;
  start: Date;
  end: Date; // exclusive
  days: number;
  label: string;
}

const KEY = /^\d{4}-\d{2}-\d{2}$/;
const MAX_DAYS = 731;

function monthStart(key: string) {
  return `${key.slice(0, 7)}-01`;
}

function prevMonthStart(key: string) {
  const [y, m] = key.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 2, 1));
  return d.toISOString().slice(0, 10);
}

function validKey(v: unknown): v is string {
  if (typeof v !== "string" || !KEY.test(v)) return false;
  const [y, m, d] = v.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function resolveRange(params: { preset?: string | string[]; from?: string | string[]; to?: string | string[] }): ReportRange {
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const today = todayKey();
  let preset = (PRESETS.some((p) => p.key === one(params.preset)) ? one(params.preset) : "month") as Preset;
  let fromKey = monthStart(today);
  let toKey = today;

  if (preset === "today") fromKey = today;
  else if (preset === "7d") fromKey = addDaysToKey(today, -6);
  else if (preset === "last_month") {
    fromKey = prevMonthStart(today);
    toKey = addDaysToKey(monthStart(today), -1);
  } else if (preset === "custom") {
    const f = one(params.from);
    const t = one(params.to);
    if (validKey(f) && validKey(t)) {
      [fromKey, toKey] = f <= t ? [f, t] : [t, f];
      if (daysBetweenKeys(fromKey, toKey) >= MAX_DAYS) fromKey = addDaysToKey(toKey, -(MAX_DAYS - 1));
    } else preset = "month";
  }

  const days = daysBetweenKeys(fromKey, toKey) + 1;
  const label =
    fromKey === toKey
      ? formatDateKey(fromKey, { day: "numeric", month: "short", year: "numeric" })
      : `${formatDateKey(fromKey, { day: "numeric", month: "short", year: fromKey.slice(0, 4) === toKey.slice(0, 4) ? undefined : "numeric" })} – ${formatDateKey(toKey, { day: "numeric", month: "short", year: "numeric" })}`;
  return {
    preset,
    fromKey,
    toKey,
    start: zonedDateTime(fromKey, "00:00"),
    end: zonedDateTime(addDaysToKey(toKey, 1), "00:00"),
    days,
    label,
  };
}

/** Query string that reproduces a range (for links and CSV export). */
export function rangeQuery(r: Pick<ReportRange, "preset" | "fromKey" | "toKey">): string {
  const p = new URLSearchParams({ preset: r.preset });
  if (r.preset === "custom") {
    p.set("from", r.fromKey);
    p.set("to", r.toKey);
  }
  return p.toString();
}

/** All date keys from..to inclusive. */
export function eachDayKey(fromKey: string, toKey: string): string[] {
  const out: string[] = [];
  for (let k = fromKey; k <= toKey; k = addDaysToKey(k, 1)) out.push(k);
  return out;
}

/** Monday of the ISO week containing the key. */
export function weekStartKey(key: string): string {
  const [y, m, d] = key.split("-").map(Number);
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return addDaysToKey(key, -((dow + 6) % 7));
}

export type Granularity = "daily" | "weekly" | "monthly";

/** Human label for a bucket key (day key, week-start key or YYYY-MM). */
export function bucketLabel(key: string, granularity: Granularity): string {
  if (granularity === "monthly") {
    return new Intl.DateTimeFormat("en-IN", { month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${key}-01T00:00:00Z`));
  }
  const d = new Date(`${key}T00:00:00Z`);
  const f = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
  return granularity === "weekly" ? `Week of ${f.format(d)}` : f.format(d);
}
