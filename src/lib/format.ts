import { BUSINESS_TZ } from "@/lib/time";

const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
const inrPrecise = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 0, maximumFractionDigits: 2 });

export function formatINR(value: number | null | undefined, precise = false): string {
  const n = Number(value ?? 0);
  return (precise ? inrPrecise : inr).format(n);
}

const dt = (opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-IN", { timeZone: BUSINESS_TZ, ...opts });
const fDateTime = dt({ day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true });
const fDate = dt({ day: "numeric", month: "short", year: "numeric" });
const fDateShort = dt({ weekday: "short", day: "numeric", month: "short" });
const fTime = dt({ hour: "numeric", minute: "2-digit", hour12: true });

const toDate = (v: string | Date) => (typeof v === "string" ? new Date(v) : v);

export const formatDateTime = (v: string | Date | null | undefined) => (v ? fDateTime.format(toDate(v)) : "—");
export const formatDate = (v: string | Date | null | undefined) => (v ? fDate.format(toDate(v)) : "—");
export const formatDateShort = (v: string | Date | null | undefined) => (v ? fDateShort.format(toDate(v)) : "—");
export const formatTime = (v: string | Date | null | undefined) => (v ? fTime.format(toDate(v)) : "—");

/** Formats a YYYY-MM-DD key without time-zone shifting. */
export function formatDateKey(key: string, opts: Intl.DateTimeFormatOptions = { weekday: "short", day: "numeric", month: "short" }) {
  const [y, m, d] = key.split("-").map(Number);
  return new Intl.DateTimeFormat("en-IN", { timeZone: "UTC", ...opts }).format(new Date(Date.UTC(y, m - 1, d)));
}

export function formatRelative(v: string | Date): string {
  const diff = toDate(v).getTime() - Date.now();
  const abs = Math.abs(diff);
  const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
  if (abs < 3_600_000) return rtf.format(Math.round(diff / 60_000), "minute");
  if (abs < 86_400_000) return rtf.format(Math.round(diff / 3_600_000), "hour");
  return rtf.format(Math.round(diff / 86_400_000), "day");
}

/** Normalises an Indian mobile number to digits with country code (e.g. 919876543210). */
export function normalizePhone(raw: string): string | null {
  const d = raw.replace(/\D/g, "");
  if (d.length === 10) return `91${d}`;
  if (d.length === 11 && d.startsWith("0")) return `91${d.slice(1)}`;
  if (d.length >= 11 && d.length <= 15) return d;
  return null;
}

/** Digits to dial or message. A number typed without a country code is taken as Indian. */
export function dialDigits(raw: string): string {
  const international = raw.trim().startsWith("+");
  return (international ? null : normalizePhone(raw)) ?? raw.replace(/\D/g, "");
}

export function formatPhone(normalized: string | null | undefined): string {
  if (!normalized) return "—";
  if (normalized.startsWith("91") && normalized.length === 12) {
    return `+91 ${normalized.slice(2, 7)} ${normalized.slice(7)}`;
  }
  return `+${normalized}`;
}

export function pluralize(n: number, word: string, plural = `${word}s`) {
  return `${n} ${n === 1 ? word : plural}`;
}

export function formatDays(days: number) {
  return Number.isInteger(days) ? pluralize(days, "day") : `${days} days`;
}
