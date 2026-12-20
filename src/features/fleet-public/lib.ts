// Client-safe helpers shared by the public fleet pages, the homepage widget
// and the booking wizard. No prices are computed here.
import { addDaysToKey, todayKey } from "@/lib/time";

export type VehicleTypeFilter = "any" | "scooter" | "motorcycle";

export interface SearchWindow {
  pickupDate: string;
  pickupTime: string;
  returnDate: string;
  returnTime: string;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export const isDateKey = (v: unknown): v is string => typeof v === "string" && DATE_RE.test(v);
export const isTime = (v: unknown): v is string => typeof v === "string" && TIME_RE.test(v);

/** Pickup/return times offered in the pickers (every 30 minutes, 6 AM – 9:30 PM). */
export const TIME_OPTIONS: string[] = Array.from({ length: 32 }, (_, i) => {
  const mins = 6 * 60 + i * 30;
  return `${String(Math.floor(mins / 60)).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`;
});

export function timeLabel(t: string): string {
  const [h, m] = t.split(":").map(Number);
  const suffix = h >= 12 ? "PM" : "AM";
  const hour = h % 12 === 0 ? 12 : h % 12;
  return `${hour}:${String(m).padStart(2, "0")} ${suffix}`;
}

/** Tomorrow 09:00 → day after 09:00 (business time zone). */
export function defaultWindow(today: string = todayKey()): SearchWindow {
  return { pickupDate: addDaysToKey(today, 1), pickupTime: "09:00", returnDate: addDaysToKey(today, 2), returnTime: "09:00" };
}

type RawParams = Record<string, string | string[] | undefined> | URLSearchParams;

function read(sp: RawParams, key: string): string | undefined {
  if (sp instanceof URLSearchParams) return sp.get(key) ?? undefined;
  const v = sp[key];
  return Array.isArray(v) ? v[0] : v;
}

/** Reads a complete, valid date window from query params, or null. */
export function windowFromParams(sp: RawParams): SearchWindow | null {
  const pickupDate = read(sp, "pickupDate");
  const returnDate = read(sp, "returnDate");
  if (!isDateKey(pickupDate) || !isDateKey(returnDate)) return null;
  const pickupTime = read(sp, "pickupTime");
  const returnTime = read(sp, "returnTime");
  return {
    pickupDate,
    returnDate,
    pickupTime: isTime(pickupTime) ? pickupTime : "09:00",
    returnTime: isTime(returnTime) ? returnTime : "09:00",
  };
}

export function typeFromParams(sp: RawParams): VehicleTypeFilter {
  const t = read(sp, "type");
  return t === "scooter" || t === "motorcycle" ? t : "any";
}

export function windowQuery(w: SearchWindow | null, extra: Record<string, string | undefined> = {}): string {
  const q = new URLSearchParams();
  if (w) {
    q.set("pickupDate", w.pickupDate);
    q.set("pickupTime", w.pickupTime);
    q.set("returnDate", w.returnDate);
    q.set("returnTime", w.returnTime);
  }
  for (const [k, v] of Object.entries(extra)) if (v) q.set(k, v);
  const s = q.toString();
  return s ? `?${s}` : "";
}

/** Window ends after it starts (string compare works for zero-padded keys). */
export function windowIsOrdered(w: SearchWindow): boolean {
  return `${w.returnDate}T${w.returnTime}` > `${w.pickupDate}T${w.pickupTime}`;
}

const RATE_LABELS: Record<string, string> = {
  weekend: "Weekend rate",
  festival: "Festival rate",
  holiday: "Holiday rate",
  season: "Season rate",
  "long weekend": "Long-weekend rate",
  demand: "Peak rate",
  custom: "Special rate",
};

/** Human hint for a non-standard daily rate category, or null for ordinary days. */
export function rateHint(category: string | null | undefined): string | null {
  if (!category || category === "standard" || category === "weekday") return null;
  return RATE_LABELS[category] ?? `${category.charAt(0).toUpperCase()}${category.slice(1)} rate`;
}

export const isPeakCategory = (c: string | null | undefined) => Boolean(rateHint(c));

/** next/image can optimise local files and Supabase storage; anything else is served as-is. */
export function isOptimizable(src: string | null | undefined): boolean {
  if (!src) return true;
  return src.startsWith("/") || /\.supabase\.co\/storage\//.test(src) || /\/storage\/v1\/object\/public\//.test(src);
}

export function availabilityText(available: number, total: number): { text: string; tone: "ok" | "low" | "none" } {
  if (total <= 0) return { text: "Currently unavailable", tone: "none" };
  if (available <= 0) return { text: "Booked out today", tone: "none" };
  if (available === 1) return { text: `Last one free today`, tone: "low" };
  return { text: `${available} of ${total} free today`, tone: "ok" };
}
