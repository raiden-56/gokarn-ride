import { addDaysToKey, dayOfWeek, zonedDateTime } from "@/lib/time";

export type CalendarView = "timeline" | "week" | "month";

export interface CalendarRange {
  view: CalendarView;
  anchor: string;
  start: string; // first day key (inclusive)
  days: number;
  span: number;
  prev: string;
  next: string;
  title: string;
}

export function mondayOf(key: string) {
  return addDaysToKey(key, -((dayOfWeek(key) + 6) % 7));
}

function monthInfo(key: string) {
  const [y, m] = key.split("-").map(Number);
  const first = `${y}-${String(m).padStart(2, "0")}-01`;
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const prev = new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 10);
  const next = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10);
  return { first, daysInMonth, prev, next };
}

export function computeRange(view: CalendarView, anchor: string, span: number): CalendarRange {
  const fmt = (k: string, o: Intl.DateTimeFormatOptions) => {
    const [y, m, d] = k.split("-").map(Number);
    return new Intl.DateTimeFormat("en-IN", { timeZone: "UTC", ...o }).format(new Date(Date.UTC(y, m - 1, d)));
  };
  if (view === "month") {
    const mi = monthInfo(anchor);
    const start = mondayOf(mi.first);
    const lastKey = addDaysToKey(mi.first, mi.daysInMonth - 1);
    const end = addDaysToKey(mondayOf(lastKey), 7);
    const [y1, m1, d1] = start.split("-").map(Number);
    const [y2, m2, d2] = end.split("-").map(Number);
    const days = Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86_400_000);
    return { view, anchor: mi.first, start, days, span, prev: mi.prev, next: mi.next, title: fmt(mi.first, { month: "long", year: "numeric" }) };
  }
  if (view === "week") {
    const start = mondayOf(anchor);
    return {
      view,
      anchor: start,
      start,
      days: 7,
      span,
      prev: addDaysToKey(start, -7),
      next: addDaysToKey(start, 7),
      title: `${fmt(start, { day: "numeric", month: "short" })} – ${fmt(addDaysToKey(start, 6), { day: "numeric", month: "short", year: "numeric" })}`,
    };
  }
  return {
    view,
    anchor,
    start: anchor,
    days: span,
    span,
    prev: addDaysToKey(anchor, -span),
    next: addDaysToKey(anchor, span),
    title: `${fmt(anchor, { day: "numeric", month: "short" })} – ${fmt(addDaysToKey(anchor, span - 1), { day: "numeric", month: "short", year: "numeric" })}`,
  };
}

export function rangeInstants(r: CalendarRange) {
  return { startAt: zonedDateTime(r.start, "00:00"), endAt: zonedDateTime(addDaysToKey(r.start, r.days), "00:00") };
}

/** Parses a Postgres tstzrange literal such as ["2026-12-20 08:04:28+00","2026-12-21 08:04:28+00"). */
export function parseRange(raw: string): { start: Date; end: Date } | null {
  const m = /^[[(]"?([^",]*)"?,"?([^",)\]]*)"?[)\]]$/.exec(raw.trim());
  if (!m) return null;
  const toDate = (s: string) => {
    if (!s || s === "infinity") return null;
    let iso = s.replace(" ", "T");
    if (/[+-]\d\d$/.test(iso)) iso += ":00";
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? null : d;
  };
  const start = toDate(m[1]);
  const end = toDate(m[2]);
  if (!start || !end) return null;
  return { start, end };
}
