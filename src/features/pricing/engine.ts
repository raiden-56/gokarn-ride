// Pure, deterministic pricing engine. It never trusts client prices: the
// server loads the QuoteContext from the database and calls computeQuote.
import {
  addDaysToKey,
  dayOfWeek,
  daysBetweenKeys,
  localDateKey,
  localMinutesOfDay,
  parseTimeToMinutes,
  weekdayName,
} from "@/lib/time";
import type {
  CalendarEntry,
  Coupon,
  DayCharge,
  PricingRule,
  PricingVehicle,
  Quote,
  QuoteContext,
  QuoteError,
  QuoteErrorCode,
  QuoteItem,
  QuoteRequest,
  QuoteResult,
} from "./types";

const MS_MIN = 60_000;
const MIN_PER_DAY = 1440;

export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const rupees = (n: number) => Math.max(0, Math.round(n));

function fail(code: QuoteErrorCode, message: string): QuoteError {
  return { ok: false, code, message };
}

const CATEGORY_BY_RULE: Record<string, string> = {
  weekday: "weekday",
  weekend: "weekend",
  day_of_week: "weekday",
  holiday: "holiday",
  festival: "festival",
  long_weekend: "long weekend",
  season: "season",
  custom_range: "custom",
  demand: "demand",
};

/** Is a rule live for the given evaluation time? */
export function ruleIsLive(rule: PricingRule, now: Date, preview = false): boolean {
  if (!rule.is_active || rule.status === "archived") return false;
  if (preview) return true;
  return rule.status === "published" && new Date(rule.effective_from).getTime() <= now.getTime();
}

function ruleMatchesDate(rule: PricingRule, vehicleId: string, dateKey: string): boolean {
  if (rule.rule_type === "duration_discount") return false;
  if (rule.vehicle_id && rule.vehicle_id !== vehicleId) return false;
  if (rule.start_date && dateKey < rule.start_date) return false;
  if (rule.end_date && dateKey > rule.end_date) return false;
  if (rule.days_of_week && rule.days_of_week.length > 0 && !rule.days_of_week.includes(dayOfWeek(dateKey))) {
    return false;
  }
  return true;
}

function applyAdjustment(base: number, rule: PricingRule): number {
  switch (rule.adjustment) {
    case "fixed_price":
      return rule.value;
    case "percent":
      return base * (1 + rule.value / 100);
    case "flat_add":
      return base + rule.value;
  }
}

export interface ResolvedRate {
  rate: number;
  category: string;
  source: DayCharge["source"];
  rule_name: string | null;
  promotion: string | null;
}

/**
 * Daily rate for a vehicle on a local date. Precedence:
 *   1. explicit calendar price for that vehicle and date
 *   2. highest-priority matching pricing rule (vehicle-specific wins ties)
 *   3. the vehicle's base daily rate
 */
export function resolveDailyRate(
  vehicle: PricingVehicle,
  dateKey: string,
  rules: PricingRule[],
  calendar: CalendarEntry[],
  now: Date,
  preview = false,
): ResolvedRate {
  const entry = calendar.find((c) => c.vehicle_id === vehicle.id && c.date === dateKey);
  if (entry) {
    return {
      rate: rupees(entry.price),
      category: entry.category || "custom",
      source: "calendar",
      rule_name: entry.label || null,
      promotion: entry.promotion || null,
    };
  }
  const candidates = rules
    .filter((r) => ruleIsLive(r, now, preview) && ruleMatchesDate(r, vehicle.id, dateKey))
    .sort(
      (a, b) =>
        b.priority - a.priority ||
        Number(Boolean(b.vehicle_id)) - Number(Boolean(a.vehicle_id)) ||
        b.created_at.localeCompare(a.created_at),
    );
  const rule = candidates[0];
  if (rule) {
    return {
      rate: rupees(applyAdjustment(vehicle.base_daily_rate, rule)),
      category: CATEGORY_BY_RULE[rule.rule_type] ?? "custom",
      source: "rule",
      rule_name: rule.name,
      promotion: null,
    };
  }
  return { rate: rupees(vehicle.base_daily_rate), category: "standard", source: "base", rule_name: null, promotion: null };
}

interface BillingSlot {
  date: string;
  fraction: number; // 1 = full day, 0.5 = half day, else hours/24
  kind: "rental_day" | "partial_day" | "hourly";
  hours?: number;
}

/** Splits a rental into billable day slots according to the billing policy. */
export function billingSlots(ctx: QuoteContext, pickupAt: Date, returnAt: Date): BillingSlot[] {
  const s = ctx.settings;
  const tz = s.timezone;
  const durMin = (returnAt.getTime() - pickupAt.getTime()) / MS_MIN;
  const slots: BillingSlot[] = [];

  if (s.billing_mode === "calendar_day") {
    const startKey = localDateKey(pickupAt, tz);
    const endKey = localDateKey(returnAt, tz);
    const span = daysBetweenKeys(startKey, endKey);
    for (let i = 0; i < span; i++) slots.push({ date: addDaysToKey(startKey, i), fraction: 1, kind: "rental_day" });
    const cutoff = parseTimeToMinutes(s.calendar_day_cutoff) + s.grace_minutes;
    if (span === 0 || localMinutesOfDay(returnAt, tz) > cutoff) {
      slots.push({ date: endKey, fraction: 1, kind: "rental_day" });
    }
    return slots;
  }

  // rolling 24-hour blocks from the pickup time
  const fullDays = Math.floor(durMin / MIN_PER_DAY);
  const remainder = durMin - fullDays * MIN_PER_DAY;
  for (let i = 0; i < fullDays; i++) {
    slots.push({
      date: localDateKey(new Date(pickupAt.getTime() + i * MIN_PER_DAY * MS_MIN), tz),
      fraction: 1,
      kind: "rental_day",
    });
  }
  const remainderIsBillable = fullDays === 0 ? remainder > 0 : remainder > s.grace_minutes;
  if (remainderIsBillable) {
    const date = localDateKey(new Date(pickupAt.getTime() + fullDays * MIN_PER_DAY * MS_MIN), tz);
    const hours = Math.ceil(remainder / 60);
    if (s.partial_day_mode === "half_day" && hours <= s.half_day_max_hours) {
      slots.push({ date, fraction: 0.5, kind: "partial_day", hours });
    } else if (s.partial_day_mode === "hourly" && ctx.vehicle.hourly_rate) {
      slots.push({ date, fraction: hours / 24, kind: "hourly", hours });
    } else {
      slots.push({ date, fraction: 1, kind: "rental_day" });
    }
  }
  return slots;
}

function couponProblem(coupon: Coupon, ctx: QuoteContext, days: number, amount: number, now: Date): string | null {
  if (!coupon.is_active) return "This code is no longer active.";
  if (coupon.valid_from && now < new Date(coupon.valid_from)) return "This code is not active yet.";
  if (coupon.valid_to && now > new Date(coupon.valid_to)) return "This code has expired.";
  if (coupon.usage_limit !== null && coupon.used_count >= coupon.usage_limit) return "This code has reached its usage limit.";
  if (coupon.min_days && days < coupon.min_days) return `This code needs a rental of at least ${coupon.min_days} days.`;
  if (coupon.min_amount && amount < coupon.min_amount) return `This code needs a rental of at least ₹${coupon.min_amount}.`;
  if (coupon.vehicle_ids && coupon.vehicle_ids.length > 0 && !coupon.vehicle_ids.includes(ctx.vehicle.id)) {
    return "This code does not apply to this vehicle.";
  }
  return null;
}

/** Computes an itemised quotation. All money is in INR. */
export function computeQuote(ctx: QuoteContext, req: QuoteRequest): QuoteResult {
  const now = req.now ?? new Date();
  const { vehicle, settings: s } = ctx;
  const pickupAt = req.pickupAt;
  const returnAt = req.returnAt;

  if (!(pickupAt instanceof Date) || Number.isNaN(pickupAt.getTime()) || Number.isNaN(returnAt.getTime())) {
    return fail("INVALID_DATES", "Please choose valid pickup and return times.");
  }
  if (returnAt.getTime() <= pickupAt.getTime()) {
    return fail("INVALID_DATES", "Return time must be after the pickup time.");
  }
  if (!req.skipLeadTime && pickupAt.getTime() < now.getTime() + s.min_lead_minutes * MS_MIN) {
    return fail(
      "LEAD_TIME",
      s.min_lead_minutes > 0
        ? `Pickups need at least ${s.min_lead_minutes} minutes' notice. Please choose a later pickup time.`
        : "Pickup time is in the past.",
    );
  }
  const durationHours = (returnAt.getTime() - pickupAt.getTime()) / 3_600_000;
  const minHours = Math.max(s.min_rental_hours, vehicle.min_rental_hours ?? 0);
  if (durationHours + 1e-9 < minHours) {
    return fail("MIN_DURATION", `The minimum rental for ${vehicle.name} is ${minHours} hours.`);
  }
  if (durationHours > s.max_rental_days * 24) {
    return fail("MAX_DURATION", `Online bookings are limited to ${s.max_rental_days} days. Please contact us for longer rentals.`);
  }

  // Delivery validation (fees come only from admin-defined zones)
  const zoneFor = (id?: string | null) => ctx.zones.find((z) => z.id === id && z.is_active);
  const pickupZone = req.pickupMode === "delivery" ? zoneFor(req.pickupZoneId) : undefined;
  const returnZone = req.returnMode === "delivery" ? zoneFor(req.returnZoneId) : undefined;
  if (req.pickupMode === "delivery" || req.returnMode === "delivery") {
    if (!s.delivery_enabled) return fail("DELIVERY_UNAVAILABLE", "Delivery is not available at the moment. Please choose shop pickup.");
    if (req.pickupMode === "delivery" && !pickupZone) return fail("ZONE_REQUIRED", "Please choose your delivery area.");
    if (req.returnMode === "delivery" && !returnZone) return fail("ZONE_REQUIRED", "Please choose your collection area.");
    for (const z of [pickupZone, returnZone]) {
      const need = Math.max(s.delivery_min_hours, z?.min_rental_hours ?? 0);
      if (z && durationHours + 1e-9 < need) {
        return fail("ZONE_MIN_DURATION", `Delivery to ${z.name} needs a rental of at least ${need} hours.`);
      }
    }
  }

  // Day-by-day rental charges
  const slots = billingSlots(ctx, pickupAt, returnAt);
  const days: DayCharge[] = [];
  const items: QuoteItem[] = [];
  for (const slot of slots) {
    const r = resolveDailyRate(vehicle, slot.date, ctx.rules, ctx.calendar, now, req.preview);
    let amount: number;
    let label: string;
    if (slot.kind === "hourly") {
      amount = Math.min(rupees((slot.hours ?? 0) * (vehicle.hourly_rate ?? 0)), r.rate);
      label = `${weekdayName(slot.date)} · ${slot.hours} h`;
    } else {
      amount = rupees(r.rate * slot.fraction);
      label = slot.kind === "partial_day" ? `${weekdayName(slot.date)} · half day` : weekdayName(slot.date);
    }
    days.push({
      date: slot.date,
      weekday: weekdayName(slot.date),
      rate: r.rate,
      fraction: round2(slot.fraction),
      amount,
      category: r.category,
      source: r.source,
      rule_name: r.rule_name,
      promotion: r.promotion,
    });
    items.push({
      kind: slot.kind,
      label: r.rule_name ? `${label} · ${r.rule_name}` : label,
      date: slot.date,
      category: r.category,
      quantity: round2(slot.fraction),
      unit_amount: r.rate,
      amount,
    });
  }
  const chargeableDays = round2(slots.reduce((n, sl) => n + sl.fraction, 0));
  const rentalAmount = days.reduce((n, d) => n + d.amount, 0);

  // Long-rental savings: best of weekly/monthly package vs duration discount (not stacked)
  const fullDayAmounts = days.filter((d) => d.fraction === 1).map((d) => d.amount);
  let packageSaving = 0;
  let packageLabel = "";
  const tryPackage = (size: number, price: number | null, name: string) => {
    if (!price || fullDayAmounts.length < size) return;
    const blocks = Math.floor(fullDayAmounts.length / size);
    const covered = fullDayAmounts.slice(0, blocks * size).reduce((a, b) => a + b, 0);
    const saving = covered - blocks * price;
    if (saving > packageSaving) {
      packageSaving = rupees(saving);
      packageLabel = `${name} package (${blocks} × ${size} days)`;
    }
  };
  tryPackage(7, vehicle.weekly_rate, "Weekly");
  tryPackage(30, vehicle.monthly_rate, "Monthly");

  const durationRule = ctx.rules
    .filter(
      (r) =>
        r.rule_type === "duration_discount" &&
        ruleIsLive(r, now, req.preview) &&
        (!r.vehicle_id || r.vehicle_id === vehicle.id) &&
        (r.min_days ?? 0) <= chargeableDays,
    )
    .map((r) => ({
      rule: r,
      amount: rupees(r.adjustment === "percent" ? (rentalAmount * Math.abs(r.value)) / 100 : Math.abs(r.value)),
    }))
    .sort((a, b) => b.amount - a.amount)[0];

  let discount = 0;
  if (packageSaving > 0 && packageSaving >= (durationRule?.amount ?? 0)) {
    discount = packageSaving;
    items.push({ kind: "package_discount", label: packageLabel, quantity: 1, unit_amount: -packageSaving, amount: -packageSaving });
  } else if (durationRule && durationRule.amount > 0) {
    discount = durationRule.amount;
    items.push({
      kind: "duration_discount",
      label: durationRule.rule.name,
      quantity: 1,
      unit_amount: -durationRule.amount,
      amount: -durationRule.amount,
    });
  }

  // Coupon
  let couponApplied: string | null = null;
  let couponError: string | null = null;
  if (req.couponCode) {
    const code = req.couponCode.trim().toUpperCase();
    const coupon = ctx.coupon && ctx.coupon.code === code ? ctx.coupon : null;
    const base = rentalAmount - discount;
    const problem = coupon ? couponProblem(coupon, ctx, chargeableDays, base, now) : "This code is not valid.";
    if (problem || !coupon) {
      couponError = problem;
    } else {
      let off =
        coupon.discount_type === "percent" ? (base * coupon.value) / 100 : Math.min(coupon.value, base);
      if (coupon.max_discount !== null) off = Math.min(off, coupon.max_discount);
      off = rupees(Math.min(off, base));
      if (off > 0) {
        discount += off;
        couponApplied = coupon.code;
        items.push({ kind: "coupon", label: `Promo code ${coupon.code}`, quantity: 1, unit_amount: -off, amount: -off });
      }
    }
  }

  // Delivery & collection
  let deliveryAmount = 0;
  if (pickupZone) {
    deliveryAmount += pickupZone.delivery_fee;
    items.push({
      kind: "delivery",
      label: `Delivery · ${pickupZone.name}`,
      quantity: 1,
      unit_amount: pickupZone.delivery_fee,
      amount: pickupZone.delivery_fee,
    });
  }
  if (returnZone) {
    deliveryAmount += returnZone.collection_fee;
    items.push({
      kind: "collection",
      label: `Collection · ${returnZone.name}`,
      quantity: 1,
      unit_amount: returnZone.collection_fee,
      amount: returnZone.collection_fee,
    });
  }

  // Optional extras
  let extrasAmount = 0;
  const billableDays = Math.max(1, Math.ceil(chargeableDays));
  for (const sel of req.extras ?? []) {
    if (!sel.quantity) continue;
    const extra = ctx.extras.find((e) => e.id === sel.extraId && e.is_active);
    if (!extra) return fail("INVALID_EXTRA", "One of the selected extras is no longer available.");
    const qty = Math.min(Math.max(1, Math.floor(sel.quantity)), extra.max_quantity);
    const amount = rupees(extra.price * qty * (extra.per_day ? billableDays : 1));
    extrasAmount += amount;
    items.push({
      kind: "extra",
      label: extra.per_day ? `${extra.name} × ${qty} · ${billableDays} day${billableDays > 1 ? "s" : ""}` : `${extra.name} × ${qty}`,
      quantity: qty,
      unit_amount: extra.price,
      amount,
    });
  }

  const total = round2(rentalAmount - discount + deliveryAmount + extrasAmount);
  const deposit = round2(vehicle.security_deposit);
  let advance = 0;
  if (total > 0) {
    advance = Math.max(s.advance_min_amount, rupees((total * s.advance_percent) / 100));
    advance = Math.min(advance, total);
  }

  const notes: string[] = [];
  if (s.billing_mode === "rolling_24h") {
    notes.push(`Charged per 24 hours from your pickup time, with a ${s.grace_minutes}-minute grace period on return.`);
  } else {
    notes.push(`Charged per calendar day. Returns after ${s.calendar_day_cutoff.slice(0, 5)} count as an extra day.`);
  }
  if (deposit > 0) notes.push("The security deposit is refundable and collected separately at pickup.");

  const quote: Quote = {
    ok: true,
    vehicle_id: vehicle.id,
    vehicle_name: vehicle.name,
    pickup_at: pickupAt.toISOString(),
    return_at: returnAt.toISOString(),
    duration_hours: round2(durationHours),
    billing_mode: s.billing_mode,
    chargeable_days: chargeableDays,
    days,
    items,
    rental_amount: round2(rentalAmount),
    discount_amount: round2(discount),
    delivery_amount: round2(deliveryAmount),
    extras_amount: round2(extrasAmount),
    adjustment_amount: 0,
    total_amount: total,
    deposit_amount: deposit,
    advance_required: round2(advance),
    balance_due: round2(total - advance),
    grand_total_with_deposit: round2(total + deposit),
    coupon_applied: couponApplied,
    coupon_error: couponError,
    notes,
    currency: "INR",
    valid_until: new Date(now.getTime() + s.quotation_validity_hours * 3_600_000).toISOString(),
    computed_at: now.toISOString(),
  };
  return quote;
}

/** Applies a manual admin adjustment (positive or negative) to a quote. */
export function withAdjustment(quote: Quote, amount: number, reason: string, settings: { advance_percent: number; advance_min_amount: number }): Quote {
  const adj = round2(amount);
  const items = [...quote.items.filter((i) => i.kind !== "adjustment")];
  const adjustment = round2(quote.adjustment_amount + adj);
  if (adjustment !== 0) {
    items.push({ kind: "adjustment", label: `Adjustment · ${reason}`, quantity: 1, unit_amount: adjustment, amount: adjustment });
  }
  const total = round2(quote.rental_amount - quote.discount_amount + quote.delivery_amount + quote.extras_amount + adjustment);
  const safeTotal = Math.max(0, total);
  let advance = 0;
  if (safeTotal > 0) {
    advance = Math.min(Math.max(settings.advance_min_amount, rupees((safeTotal * settings.advance_percent) / 100)), safeTotal);
  }
  return {
    ...quote,
    items,
    adjustment_amount: adjustment,
    total_amount: safeTotal,
    advance_required: advance,
    balance_due: round2(safeTotal - advance),
    grand_total_with_deposit: round2(safeTotal + quote.deposit_amount),
  };
}

/** Price an extension: the extra period from the current return to the new return. */
export function computeExtensionQuote(ctx: QuoteContext, currentReturn: Date, newReturn: Date, now = new Date()): QuoteResult {
  const relaxed: QuoteContext = {
    ...ctx,
    settings: { ...ctx.settings, min_rental_hours: 1, min_lead_minutes: 0, delivery_enabled: true },
    vehicle: { ...ctx.vehicle, min_rental_hours: null, security_deposit: 0 },
    coupon: null,
  };
  return computeQuote(relaxed, {
    pickupAt: currentReturn,
    returnAt: newReturn,
    pickupMode: "shop",
    returnMode: "shop",
    now,
    skipLeadTime: true,
  });
}
