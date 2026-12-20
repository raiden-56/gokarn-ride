// Time-zone helpers. The business runs on India Standard Time; all dates a
// customer picks are interpreted in the business time zone and stored as UTC.
import { fromZonedTime } from "date-fns-tz";

export const BUSINESS_TZ = "Asia/Kolkata";

const keyFormatters = new Map<string, Intl.DateTimeFormat>();
function keyFormatter(tz: string) {
  let f = keyFormatters.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat("en-CA", {
      timeZone: tz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    });
    keyFormatters.set(tz, f);
  }
  return f;
}

function parts(date: Date, tz: string) {
  const out: Record<string, string> = {};
  for (const p of keyFormatter(tz).formatToParts(date)) out[p.type] = p.value;
  return out;
}

/** Local calendar date (YYYY-MM-DD) of an instant in the given zone. */
export function localDateKey(date: Date, tz: string = BUSINESS_TZ): string {
  const p = parts(date, tz);
  return `${p.year}-${p.month}-${p.day}`;
}

/** Minutes after local midnight for an instant in the given zone. */
export function localMinutesOfDay(date: Date, tz: string = BUSINESS_TZ): number {
  const p = parts(date, tz);
  return Number(p.hour) * 60 + Number(p.minute);
}

/** Day of week (0 = Sunday) for a YYYY-MM-DD key. */
export function dayOfWeek(dateKey: string): number {
  const [y, m, d] = dateKey.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function weekdayName(dateKey: string): string {
  return ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][dayOfWeek(dateKey)];
}

export function addDaysToKey(dateKey: string, days: number): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

export function daysBetweenKeys(fromKey: string, toKey: string): number {
  const [y1, m1, d1] = fromKey.split("-").map(Number);
  const [y2, m2, d2] = toKey.split("-").map(Number);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86_400_000);
}

/** "2026-12-24" + "09:30" in business time -> UTC Date. */
export function zonedDateTime(dateKey: string, time: string, tz: string = BUSINESS_TZ): Date {
  const t = time.length === 5 ? `${time}:00` : time;
  return fromZonedTime(`${dateKey}T${t}`, tz);
}

export function parseTimeToMinutes(time: string): number {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + (m || 0);
}

export function todayKey(tz: string = BUSINESS_TZ): string {
  return localDateKey(new Date(), tz);
}
