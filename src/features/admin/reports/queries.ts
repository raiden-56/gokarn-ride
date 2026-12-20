import "server-only";

// Report calculations. All reads use the signed-in admin's Supabase client
// (RLS applies). Money comes only from recorded, verified data:
//   revenue   = verified payments (by paid_at) − processed refunds (by processed_at)
//   deposits  = security_deposits, reported separately (never revenue)

import type { createClient } from "@/lib/supabase/server";
import { localDateKey, todayKey, zonedDateTime } from "@/lib/time";
import { PENDING_REQUEST_STATUSES } from "@/lib/status";
import type { BookingStatus, DepositStatus, EnquiryStatus, EnquiryType, PaymentKind, PaymentMethod } from "@/types/db";
import { bucketLabel, eachDayKey, weekStartKey, type Granularity, type ReportRange } from "./range";

type DB = Awaited<ReturnType<typeof createClient>>;

const PAGE = 1000;
const MAX_ROWS = 100_000;

/** Reads every page of a query (PostgREST caps responses at 1000 rows). */
async function fetchAll<T>(build: (from: number, to: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; from < MAX_ROWS; from += PAGE) {
    const { data, error } = await build(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    const rows = (data ?? []) as T[];
    out.push(...rows);
    if (rows.length < PAGE) break;
  }
  return out;
}

const n = (v: unknown) => Number(v ?? 0) || 0;
const round2 = (v: number) => Math.round(v * 100) / 100;

export const CONVERTED_STATUSES: BookingStatus[] = ["confirmed", "handed_over", "active", "returned", "completed"];
export const LOST_STATUSES: BookingStatus[] = ["cancelled", "rejected", "no_show", "expired"];
export const OUTSTANDING_STATUSES: BookingStatus[] = ["confirmed", "handed_over", "active", "returned"];

// ===================================================================== revenue

export interface RevenueBucket {
  key: string; // day key, week start key or YYYY-MM
  label: string;
  payments: number;
  refunds: number;
  net: number;
  depositsCollected: number;
  depositsRefunded: number;
}

export interface RevenueReport {
  daily: RevenueBucket[];
  weekly: RevenueBucket[];
  monthly: RevenueBucket[];
  totals: { payments: number; refunds: number; net: number; depositsCollected: number; depositsRefunded: number; paymentCount: number; pendingVerification: number; pendingVerificationCount: number };
  byMethod: { method: PaymentMethod; amount: number; count: number }[];
  byKind: { kind: PaymentKind; amount: number }[];
  payments: { paid_at: string; amount: number; method: PaymentMethod; kind: PaymentKind; transaction_ref: string | null; reference: string }[];
  refunds: { processed_at: string; amount: number; method: PaymentMethod; reason: string; reference: string }[];
}

export async function revenueReport(sb: DB, range: ReportRange): Promise<RevenueReport> {
  const s = range.start.toISOString();
  const e = range.end.toISOString();
  type P = { paid_at: string; amount: number; method: PaymentMethod; kind: PaymentKind; transaction_ref: string | null; verification_status: string; bookings: { reference: string } | null };
  type R = { processed_at: string; amount: number; method: PaymentMethod; reason: string; bookings: { reference: string } | null };
  type D = { amount_collected: number; collected_at: string | null; refund_amount: number; refunded_at: string | null };
  const [payments, refunds, depCollected, depRefunded] = await Promise.all([
    fetchAll<P>((a, b) =>
      sb.from("payments").select("paid_at, amount, method, kind, transaction_ref, verification_status, bookings(reference)").in("verification_status", ["verified", "pending"]).gte("paid_at", s).lt("paid_at", e).order("paid_at").order("id").range(a, b),
    ),
    fetchAll<R>((a, b) => sb.from("refunds").select("processed_at, amount, method, reason, bookings(reference)").eq("status", "processed").gte("processed_at", s).lt("processed_at", e).order("processed_at").order("id").range(a, b)),
    fetchAll<D>((a, b) => sb.from("security_deposits").select("amount_collected, collected_at, refund_amount, refunded_at").gte("collected_at", s).lt("collected_at", e).order("id").range(a, b)),
    fetchAll<D>((a, b) => sb.from("security_deposits").select("amount_collected, collected_at, refund_amount, refunded_at").gte("refunded_at", s).lt("refunded_at", e).order("id").range(a, b)),
  ]);

  const days = new Map<string, RevenueBucket>();
  for (const k of eachDayKey(range.fromKey, range.toKey)) days.set(k, { key: k, label: bucketLabel(k, "daily"), payments: 0, refunds: 0, net: 0, depositsCollected: 0, depositsRefunded: 0 });
  const bucket = (iso: string) => days.get(localDateKey(new Date(iso)));

  const verified = payments.filter((p) => p.verification_status === "verified");
  const pending = payments.filter((p) => p.verification_status === "pending");
  const methods = new Map<PaymentMethod, { amount: number; count: number }>();
  const kinds = new Map<PaymentKind, number>();
  for (const p of verified) {
    const b = bucket(p.paid_at);
    if (b) b.payments += n(p.amount);
    const m = methods.get(p.method) ?? { amount: 0, count: 0 };
    m.amount += n(p.amount);
    m.count += 1;
    methods.set(p.method, m);
    kinds.set(p.kind, (kinds.get(p.kind) ?? 0) + n(p.amount));
  }
  for (const r of refunds) {
    const b = bucket(r.processed_at);
    if (b) b.refunds += n(r.amount);
  }
  for (const d of depCollected) {
    const b = d.collected_at ? bucket(d.collected_at) : undefined;
    if (b) b.depositsCollected += n(d.amount_collected);
  }
  for (const d of depRefunded) {
    const b = d.refunded_at ? bucket(d.refunded_at) : undefined;
    if (b) b.depositsRefunded += n(d.refund_amount);
  }
  const daily = [...days.values()].map((b) => ({ ...b, net: round2(b.payments - b.refunds) }));

  const group = (keyOf: (k: string) => string, gran: Granularity) => {
    const map = new Map<string, RevenueBucket>();
    for (const d of daily) {
      const k = keyOf(d.key);
      const g = map.get(k) ?? { key: k, label: bucketLabel(k, gran), payments: 0, refunds: 0, net: 0, depositsCollected: 0, depositsRefunded: 0 };
      g.payments += d.payments;
      g.refunds += d.refunds;
      g.net += d.net;
      g.depositsCollected += d.depositsCollected;
      g.depositsRefunded += d.depositsRefunded;
      map.set(k, g);
    }
    return [...map.values()].map((g) => ({ ...g, payments: round2(g.payments), refunds: round2(g.refunds), net: round2(g.net) }));
  };

  const sum = (rows: RevenueBucket[], k: keyof Omit<RevenueBucket, "key" | "label">) => round2(rows.reduce((t, r) => t + r[k], 0));
  return {
    daily,
    weekly: group(weekStartKey, "weekly"),
    monthly: group((k) => k.slice(0, 7), "monthly"),
    totals: {
      payments: sum(daily, "payments"),
      refunds: sum(daily, "refunds"),
      net: sum(daily, "net"),
      depositsCollected: sum(daily, "depositsCollected"),
      depositsRefunded: sum(daily, "depositsRefunded"),
      paymentCount: verified.length,
      pendingVerification: round2(pending.reduce((t, p) => t + n(p.amount), 0)),
      pendingVerificationCount: pending.length,
    },
    byMethod: [...methods.entries()].map(([method, v]) => ({ method, amount: round2(v.amount), count: v.count })).sort((a, b) => b.amount - a.amount),
    byKind: [...kinds.entries()].map(([kind, amount]) => ({ kind, amount: round2(amount) })),
    payments: verified.map((p) => ({ paid_at: p.paid_at, amount: n(p.amount), method: p.method, kind: p.kind, transaction_ref: p.transaction_ref, reference: p.bookings?.reference ?? "" })),
    refunds: refunds.map((r) => ({ processed_at: r.processed_at, amount: n(r.amount), method: r.method, reason: r.reason, reference: r.bookings?.reference ?? "" })),
  };
}

// ===================================================================== bookings in range (conversion, cancellations, popularity)

export interface BookingLite {
  id: string;
  reference: string;
  status: BookingStatus;
  vehicle_id: string;
  source: string;
  total_amount: number;
  amount_paid: number;
  approved_at: string | null;
  created_at: string;
  pickup_at: string;
}

export async function bookingsCreatedIn(sb: DB, range: ReportRange): Promise<BookingLite[]> {
  return fetchAll<BookingLite>((a, b) =>
    sb
      .from("bookings")
      .select("id, reference, status, vehicle_id, source, total_amount, amount_paid, approved_at, created_at, pickup_at")
      .gte("created_at", range.start.toISOString())
      .lt("created_at", range.end.toISOString())
      .order("created_at")
      .order("id")
      .range(a, b),
  );
}

export interface ConversionReport {
  requests: number;
  approved: number;
  converted: number;
  completed: number;
  stillOpen: number;
  lost: number;
  conversionRate: number; // converted / requests
  cancellationRate: number; // lost / requests
  byStatus: { status: BookingStatus; count: number }[];
  bySource: { source: string; requests: number; converted: number }[];
  lostBreakdown: { status: BookingStatus; count: number }[];
}

export function conversionReport(rows: BookingLite[]): ConversionReport {
  const count = (pred: (b: BookingLite) => boolean) => rows.filter(pred).length;
  const requests = rows.length;
  const converted = count((b) => CONVERTED_STATUSES.includes(b.status));
  const lost = count((b) => LOST_STATUSES.includes(b.status));
  const statusMap = new Map<BookingStatus, number>();
  const sources = new Map<string, { requests: number; converted: number }>();
  for (const b of rows) {
    statusMap.set(b.status, (statusMap.get(b.status) ?? 0) + 1);
    const s = sources.get(b.source) ?? { requests: 0, converted: 0 };
    s.requests += 1;
    if (CONVERTED_STATUSES.includes(b.status)) s.converted += 1;
    sources.set(b.source, s);
  }
  return {
    requests,
    approved: count((b) => !!b.approved_at),
    converted,
    completed: count((b) => b.status === "completed"),
    stillOpen: requests - converted - lost,
    lost,
    conversionRate: requests ? converted / requests : 0,
    cancellationRate: requests ? lost / requests : 0,
    byStatus: [...statusMap.entries()].map(([status, c]) => ({ status, count: c })).sort((a, b) => b.count - a.count),
    bySource: [...sources.entries()].map(([source, v]) => ({ source, ...v })).sort((a, b) => b.requests - a.requests),
    lostBreakdown: LOST_STATUSES.map((status) => ({ status, count: statusMap.get(status) ?? 0 })),
  };
}

// ===================================================================== utilisation

export interface UtilisationRow {
  vehicle_id: string;
  vehicle: string;
  units: number;
  occupiedHours: number;
  availableHours: number;
  pct: number;
}

export interface UtilisationReport {
  overallPct: number;
  occupiedHours: number;
  availableHours: number;
  unitCount: number;
  rows: UtilisationRow[];
}

/** Parses a Postgres tstzrange literal like ["2026-12-20 04:30:00+00","2026-12-21 05:00:00+00"). */
export function parseTsRange(v: string): [Date, Date] | null {
  const m = /^[[(]"?([^",]*)"?,"?([^",]*)"?[\])]$/.exec(v.trim());
  if (!m) return null;
  const iso = (s: string) => new Date(s.replace(" ", "T").replace(/([+-]\d{2})$/, "$1:00"));
  const a = iso(m[1]);
  const b = iso(m[2]);
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return null;
  return [a, b];
}

export async function utilisationReport(sb: DB, range: ReportRange): Promise<UtilisationReport> {
  type Unit = { id: string; vehicle_id: string; archived_at: string | null; vehicles: { name: string } | null };
  type Entry = { unit_id: string; period: string; active: boolean; released_at: string | null; release_reason: string | null };
  const rangeLiteral = `[${range.start.toISOString()},${range.end.toISOString()})`;
  const [units, entries] = await Promise.all([
    fetchAll<Unit>((a, b) => sb.from("fleet_units").select("id, vehicle_id, archived_at, vehicles(name)").order("id").range(a, b)),
    fetchAll<Entry>((a, b) =>
      sb
        .from("vehicle_availability")
        .select("unit_id, period, active, released_at, release_reason")
        .in("kind", ["reservation", "rental"])
        .or("active.eq.true,release_reason.eq.returned")
        .overlaps("period", rangeLiteral)
        .order("id")
        .range(a, b),
    ),
  ]);
  const startMs = range.start.getTime();
  const rangeEndMs = range.end.getTime();
  const H = 3_600_000;

  const perUnitAvail = new Map<string, number>();
  const unitVehicle = new Map<string, Unit>();
  for (const u of units) {
    const until = u.archived_at ? Math.min(new Date(u.archived_at).getTime(), rangeEndMs) : rangeEndMs;
    if (until <= startMs) continue; // archived before the range
    perUnitAvail.set(u.id, (until - startMs) / H);
    unitVehicle.set(u.id, u);
  }

  const occupied = new Map<string, number>();
  for (const e of entries) {
    const p = parseTsRange(e.period);
    if (!p || !unitVehicle.has(e.unit_id)) continue;
    let to = p[1].getTime();
    if (!e.active && e.released_at) to = Math.min(to, new Date(e.released_at).getTime()); // returned early
    const from = Math.max(p[0].getTime(), startMs);
    to = Math.min(to, rangeEndMs);
    if (to > from) occupied.set(e.unit_id, (occupied.get(e.unit_id) ?? 0) + (to - from) / H);
  }

  const byVehicle = new Map<string, UtilisationRow>();
  for (const [unitId, avail] of perUnitAvail) {
    const u = unitVehicle.get(unitId)!;
    const row = byVehicle.get(u.vehicle_id) ?? { vehicle_id: u.vehicle_id, vehicle: u.vehicles?.name ?? "Vehicle", units: 0, occupiedHours: 0, availableHours: 0, pct: 0 };
    row.units += 1;
    row.availableHours += avail;
    row.occupiedHours += Math.min(occupied.get(unitId) ?? 0, avail);
    byVehicle.set(u.vehicle_id, row);
  }
  const rows = [...byVehicle.values()]
    .map((r) => ({ ...r, occupiedHours: round2(r.occupiedHours), availableHours: round2(r.availableHours), pct: r.availableHours ? r.occupiedHours / r.availableHours : 0 }))
    .sort((a, b) => b.pct - a.pct);
  const occ = rows.reduce((t, r) => t + r.occupiedHours, 0);
  const av = rows.reduce((t, r) => t + r.availableHours, 0);
  return { overallPct: av ? occ / av : 0, occupiedHours: round2(occ), availableHours: round2(av), unitCount: perUnitAvail.size, rows };
}

// ===================================================================== popular vehicles

export interface VehiclePopularityRow {
  vehicle_id: string;
  vehicle: string;
  requests: number;
  confirmed: number;
  revenue: number; // quoted total of converted bookings
  conversionRate: number;
}

export async function vehiclePopularity(sb: DB, rows: BookingLite[]): Promise<VehiclePopularityRow[]> {
  const { data } = await sb.from("vehicles").select("id, name");
  const names = new Map(((data ?? []) as { id: string; name: string }[]).map((v) => [v.id, v.name]));
  const map = new Map<string, VehiclePopularityRow>();
  for (const b of rows) {
    const r = map.get(b.vehicle_id) ?? { vehicle_id: b.vehicle_id, vehicle: names.get(b.vehicle_id) ?? "Vehicle", requests: 0, confirmed: 0, revenue: 0, conversionRate: 0 };
    r.requests += 1;
    if (CONVERTED_STATUSES.includes(b.status)) {
      r.confirmed += 1;
      r.revenue += n(b.total_amount);
    }
    map.set(b.vehicle_id, r);
  }
  return [...map.values()]
    .map((r) => ({ ...r, revenue: round2(r.revenue), conversionRate: r.requests ? r.confirmed / r.requests : 0 }))
    .sort((a, b) => b.confirmed - a.confirmed || b.requests - a.requests);
}

// ===================================================================== pending enquiries (current snapshot)

export interface PendingRequestRow {
  id: string;
  reference: string;
  status: BookingStatus;
  customer: string;
  phone: string;
  vehicle: string;
  pickup_at: string;
  created_at: string;
}
export interface OpenEnquiryRow {
  id: string;
  type: EnquiryType;
  status: EnquiryStatus;
  name: string;
  phone: string;
  subject: string;
  created_at: string;
}

export async function pendingReport(sb: DB): Promise<{ requests: PendingRequestRow[]; enquiries: OpenEnquiryRow[] }> {
  type B = { id: string; reference: string; status: BookingStatus; pickup_at: string; created_at: string; customer_snapshot: { full_name?: string; phone?: string } | null; vehicles: { name: string } | null };
  const [requests, enquiries] = await Promise.all([
    fetchAll<B>((a, b) =>
      sb.from("bookings").select("id, reference, status, pickup_at, created_at, customer_snapshot, vehicles(name)").in("status", PENDING_REQUEST_STATUSES).order("created_at").order("id").range(a, b),
    ),
    fetchAll<OpenEnquiryRow>((a, b) => sb.from("enquiries").select("id, type, status, name, phone, subject, created_at").in("status", ["new", "in_progress"]).order("created_at").order("id").range(a, b)),
  ]);
  return {
    requests: requests.map((b) => ({
      id: b.id,
      reference: b.reference,
      status: b.status,
      customer: b.customer_snapshot?.full_name ?? "",
      phone: b.customer_snapshot?.phone ?? "",
      vehicle: b.vehicles?.name ?? "",
      pickup_at: b.pickup_at,
      created_at: b.created_at,
    })),
    enquiries,
  };
}

// ===================================================================== outstanding payments (current snapshot)

export interface OutstandingRow {
  id: string;
  reference: string;
  status: BookingStatus;
  customer: string;
  phone: string;
  vehicle: string;
  pickup_at: string;
  return_at: string;
  total: number;
  paid: number;
  balance: number;
}

export async function outstandingReport(sb: DB): Promise<OutstandingRow[]> {
  type B = { id: string; reference: string; status: BookingStatus; pickup_at: string; return_at: string; total_amount: number; amount_paid: number; customer_snapshot: { full_name?: string; phone?: string } | null; vehicles: { name: string } | null };
  const rows = await fetchAll<B>((a, b) =>
    sb
      .from("bookings")
      .select("id, reference, status, pickup_at, return_at, total_amount, amount_paid, customer_snapshot, vehicles(name)")
      .in("status", OUTSTANDING_STATUSES)
      .order("pickup_at")
      .order("id")
      .range(a, b),
  );
  return rows
    .filter((b) => n(b.total_amount) > n(b.amount_paid))
    .map((b) => ({
      id: b.id,
      reference: b.reference,
      status: b.status,
      customer: b.customer_snapshot?.full_name ?? "",
      phone: b.customer_snapshot?.phone ?? "",
      vehicle: b.vehicles?.name ?? "",
      pickup_at: b.pickup_at,
      return_at: b.return_at,
      total: n(b.total_amount),
      paid: n(b.amount_paid),
      balance: round2(n(b.total_amount) - n(b.amount_paid)),
    }));
}

// ===================================================================== deposits

export interface DepositRow {
  id: string;
  booking_id: string;
  reference: string;
  booking_status: BookingStatus;
  customer: string;
  status: DepositStatus;
  collected: number;
  deduction: number;
  refund: number;
  collected_at: string | null;
  refunded_at: string | null;
  return_at: string;
}

export interface DepositReport {
  pending: DepositRow[]; // money held: collected / refund pending
  refunded: DepositRow[]; // refunded (fully/partially) within the range
  totals: { held: number; dueNow: number; dueNowCount: number; refundedInRange: number; deductionsInRange: number; forfeitedInRange: number };
}

export async function depositReport(sb: DB, range: ReportRange): Promise<DepositReport> {
  type D = {
    id: string;
    booking_id: string;
    status: DepositStatus;
    amount_collected: number;
    deduction_amount: number;
    refund_amount: number;
    collected_at: string | null;
    refunded_at: string | null;
    updated_at: string;
    bookings: { reference: string; status: BookingStatus; return_at: string; customer_snapshot: { full_name?: string } | null } | null;
  };
  const cols = "id, booking_id, status, amount_collected, deduction_amount, refund_amount, collected_at, refunded_at, updated_at, bookings(reference, status, return_at, customer_snapshot)";
  const [held, refunded, forfeited] = await Promise.all([
    fetchAll<D>((a, b) => sb.from("security_deposits").select(cols).in("status", ["collected", "refund_pending"]).order("id").range(a, b)),
    fetchAll<D>((a, b) =>
      sb.from("security_deposits").select(cols).in("status", ["refunded", "partially_refunded"]).gte("refunded_at", range.start.toISOString()).lt("refunded_at", range.end.toISOString()).order("refunded_at").order("id").range(a, b),
    ),
    fetchAll<D>((a, b) =>
      sb.from("security_deposits").select(cols).eq("status", "forfeited").gte("updated_at", range.start.toISOString()).lt("updated_at", range.end.toISOString()).order("id").range(a, b),
    ),
  ]);
  const map = (d: D): DepositRow => ({
    id: d.id,
    booking_id: d.booking_id,
    reference: d.bookings?.reference ?? "",
    booking_status: d.bookings?.status ?? "completed",
    customer: d.bookings?.customer_snapshot?.full_name ?? "",
    status: d.status,
    collected: n(d.amount_collected),
    deduction: n(d.deduction_amount),
    refund: n(d.refund_amount),
    collected_at: d.collected_at,
    refunded_at: d.refunded_at,
    return_at: d.bookings?.return_at ?? "",
  });
  const pending = held.map(map).sort((a, b) => (a.status === "refund_pending" ? -1 : 1) - (b.status === "refund_pending" ? -1 : 1) || a.return_at.localeCompare(b.return_at));
  // A deposit is due for refund once the vehicle is back (or the booking ended without a rental).
  const due = pending.filter((d) => d.status === "refund_pending" || ["returned", "completed", "cancelled", "no_show"].includes(d.booking_status));
  const ref = refunded.map(map);
  return {
    pending,
    refunded: ref,
    totals: {
      held: round2(pending.reduce((t, d) => t + d.collected - d.refund, 0)),
      dueNow: round2(due.reduce((t, d) => t + Math.max(0, d.collected - d.deduction - d.refund), 0)),
      dueNowCount: due.length,
      refundedInRange: round2(ref.reduce((t, d) => t + d.refund, 0)),
      deductionsInRange: round2(ref.reduce((t, d) => t + d.deduction, 0)),
      forfeitedInRange: round2(forfeited.reduce((t, d) => t + n(d.amount_collected), 0)),
    },
  };
}

// ===================================================================== seasonal demand (last 12 months, by pickup month)

export interface SeasonalRow {
  month: string; // YYYY-MM
  label: string;
  requests: number;
  confirmed: number;
  lost: number;
}

export async function seasonalReport(sb: DB): Promise<SeasonalRow[]> {
  const today = todayKey();
  const [y, m] = today.split("-").map(Number);
  const months: string[] = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(Date.UTC(y, m - 1 - i, 1));
    months.push(d.toISOString().slice(0, 7));
  }
  const start = zonedDateTime(`${months[0]}-01`, "00:00");
  const nextMonth = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10);
  const end = zonedDateTime(nextMonth, "00:00");
  const rows = await fetchAll<{ status: BookingStatus; pickup_at: string }>((a, b) =>
    sb.from("bookings").select("status, pickup_at").gte("pickup_at", start.toISOString()).lt("pickup_at", end.toISOString()).order("pickup_at").order("id").range(a, b),
  );
  const fmt = new Intl.DateTimeFormat("en-IN", { month: "short", year: "2-digit", timeZone: "UTC" });
  const map = new Map(months.map((k) => [k, { month: k, label: fmt.format(new Date(`${k}-01T00:00:00Z`)), requests: 0, confirmed: 0, lost: 0 }]));
  for (const r of rows) {
    const k = localDateKey(new Date(r.pickup_at)).slice(0, 7);
    const row = map.get(k);
    if (!row) continue;
    row.requests += 1;
    if (CONVERTED_STATUSES.includes(r.status)) row.confirmed += 1;
    if (LOST_STATUSES.includes(r.status)) row.lost += 1;
  }
  return [...map.values()];
}
