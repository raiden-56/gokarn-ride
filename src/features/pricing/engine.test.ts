import { describe, expect, it } from "vitest";
import { computeExtensionQuote, computeQuote, resolveDailyRate, withAdjustment } from "./engine";
import type { PricingRule, Quote, QuoteContext } from "./types";
import { zonedDateTime } from "@/lib/time";

const NOW = new Date("2027-01-10T04:30:00Z"); // Sun 10 Jan 2027, 10:00 IST

function rule(partial: Partial<PricingRule>): PricingRule {
  return {
    id: crypto.randomUUID(),
    vehicle_id: null,
    name: "Rule",
    rule_type: "custom_range",
    status: "published",
    adjustment: "percent",
    value: 0,
    days_of_week: null,
    start_date: null,
    end_date: null,
    min_days: null,
    priority: 0,
    effective_from: "2020-01-01T00:00:00Z",
    is_active: true,
    created_at: "2026-01-01T00:00:00Z",
    ...partial,
  };
}

function ctx(over: Partial<QuoteContext> = {}, settings: Partial<QuoteContext["settings"]> = {}): QuoteContext {
  return {
    vehicle: {
      id: "v1",
      name: "Honda Activa",
      base_daily_rate: 450,
      hourly_rate: 60,
      weekly_rate: 2700,
      monthly_rate: null,
      security_deposit: 1000,
      min_rental_hours: null,
    },
    settings: {
      timezone: "Asia/Kolkata",
      billing_mode: "rolling_24h",
      grace_minutes: 60,
      partial_day_mode: "full_day",
      half_day_max_hours: 6,
      calendar_day_cutoff: "10:00:00",
      min_rental_hours: 12,
      max_rental_days: 45,
      min_lead_minutes: 60,
      quotation_validity_hours: 24,
      advance_percent: 30,
      advance_min_amount: 200,
      delivery_enabled: true,
      delivery_min_hours: 24,
      ...settings,
    },
    rules: [],
    calendar: [],
    zones: [
      { id: "z1", name: "Town", delivery_fee: 100, collection_fee: 100, min_rental_hours: null, is_active: true },
      { id: "z2", name: "Om Beach", delivery_fee: 150, collection_fee: 150, min_rental_hours: 48, is_active: true },
    ],
    extras: [
      { id: "e1", name: "Extra helmet", price: 50, per_day: true, max_quantity: 1, is_active: true },
      { id: "e2", name: "Rain poncho", price: 120, per_day: false, max_quantity: 2, is_active: true },
    ],
    coupon: null,
    ...over,
  };
}

const at = (date: string, time: string) => zonedDateTime(date, time);
const ok = (r: ReturnType<typeof computeQuote>): Quote => {
  if (!r.ok) throw new Error(`${r.code}: ${r.message}`);
  return r;
};

describe("pricing engine", () => {
  it("charges the base rate per 24-hour block", () => {
    const q = ok(computeQuote(ctx(), { pickupAt: at("2027-01-12", "09:00"), returnAt: at("2027-01-14", "09:00"), pickupMode: "shop", returnMode: "shop", now: NOW }));
    expect(q.chargeable_days).toBe(2);
    expect(q.rental_amount).toBe(900);
    expect(q.total_amount).toBe(900);
    expect(q.deposit_amount).toBe(1000);
    expect(q.advance_required).toBe(270);
    expect(q.balance_due).toBe(630);
    expect(q.grand_total_with_deposit).toBe(1900);
  });

  it("matches the Friday–Sunday example with weekend rules, pickup charge and discount", () => {
    const c = ctx({
      rules: [rule({ name: "Weekend", rule_type: "weekend", adjustment: "fixed_price", value: 500, days_of_week: [0, 6], priority: 10 })],
      calendar: [{ vehicle_id: "v1", date: "2027-01-15", price: 450, category: "weekday", label: "", promotion: "" }],
      zones: [{ id: "z1", name: "Town", delivery_fee: 100, collection_fee: 0, min_rental_hours: null, is_active: true }],
      coupon: { code: "SAVE50", discount_type: "flat", value: 50, max_discount: null, min_amount: null, min_days: null, valid_from: null, valid_to: null, usage_limit: null, used_count: 0, vehicle_ids: null, is_active: true },
    });
    // Fri 15 Jan 2027 09:00 -> Mon 18 Jan 09:00 = Fri, Sat, Sun
    const q = ok(computeQuote(c, { pickupAt: at("2027-01-15", "09:00"), returnAt: at("2027-01-18", "09:00"), pickupMode: "delivery", pickupZoneId: "z1", returnMode: "shop", couponCode: "save50", now: NOW }));
    expect(q.days.map((d) => d.amount)).toEqual([450, 500, 500]);
    expect(q.rental_amount).toBe(1450);
    expect(q.delivery_amount).toBe(100);
    expect(q.discount_amount).toBe(50);
    expect(q.total_amount).toBe(1500);
    expect(q.grand_total_with_deposit).toBe(2500);
    expect(q.coupon_applied).toBe("SAVE50");
  });

  it("gives calendar prices precedence over rules, and priority/vehicle-specific rules over global", () => {
    const c = ctx({
      rules: [
        rule({ name: "Season", value: 20, start_date: "2027-01-01", end_date: "2027-01-31", priority: 5 }),
        rule({ name: "Festival", value: 50, start_date: "2027-01-14", end_date: "2027-01-14", priority: 50 }),
        rule({ name: "Activa only", vehicle_id: "v1", value: 10, start_date: "2027-01-01", end_date: "2027-01-31", priority: 5, created_at: "2025-01-01T00:00:00Z" }),
      ],
      calendar: [{ vehicle_id: "v1", date: "2027-01-13", price: 999, category: "demand", label: "Surge", promotion: "" }],
    });
    const v = c.vehicle;
    expect(resolveDailyRate(v, "2027-01-13", c.rules, c.calendar, NOW).rate).toBe(999);
    expect(resolveDailyRate(v, "2027-01-14", c.rules, c.calendar, NOW).rate).toBe(675);
    expect(resolveDailyRate(v, "2027-01-12", c.rules, c.calendar, NOW).rate).toBe(495); // vehicle-specific wins the tie
    expect(resolveDailyRate(v, "2027-02-01", c.rules, c.calendar, NOW).rate).toBe(450);
  });

  it("ignores draft and future-scheduled rules unless previewing", () => {
    const rules = [
      rule({ name: "Draft", value: 100, status: "draft", priority: 10 }),
      rule({ name: "Future", value: 50, effective_from: "2027-02-01T00:00:00Z", priority: 5 }),
    ];
    const v = ctx().vehicle;
    expect(resolveDailyRate(v, "2027-01-12", rules, [], NOW).rate).toBe(450);
    expect(resolveDailyRate(v, "2027-01-12", rules, [], NOW, true).rate).toBe(900);
  });

  it("applies the grace period and half-day partial billing", () => {
    const c = ctx({}, { partial_day_mode: "half_day" });
    const within = ok(computeQuote(c, { pickupAt: at("2027-01-12", "09:00"), returnAt: at("2027-01-13", "09:45"), pickupMode: "shop", returnMode: "shop", now: NOW }));
    expect(within.chargeable_days).toBe(1);
    const half = ok(computeQuote(c, { pickupAt: at("2027-01-12", "09:00"), returnAt: at("2027-01-13", "13:00"), pickupMode: "shop", returnMode: "shop", now: NOW }));
    expect(half.chargeable_days).toBe(1.5);
    expect(half.rental_amount).toBe(675);
    const full = ok(computeQuote(c, { pickupAt: at("2027-01-12", "09:00"), returnAt: at("2027-01-13", "18:00"), pickupMode: "shop", returnMode: "shop", now: NOW }));
    expect(full.chargeable_days).toBe(2);
  });

  it("bills hourly partial days capped at the day rate", () => {
    const c = ctx({}, { partial_day_mode: "hourly" });
    const q = ok(computeQuote(c, { pickupAt: at("2027-01-12", "09:00"), returnAt: at("2027-01-13", "12:00"), pickupMode: "shop", returnMode: "shop", now: NOW }));
    expect(q.rental_amount).toBe(450 + 180);
    const capped = ok(computeQuote(c, { pickupAt: at("2027-01-12", "09:00"), returnAt: at("2027-01-13", "20:00"), pickupMode: "shop", returnMode: "shop", now: NOW }));
    expect(capped.rental_amount).toBe(900);
  });

  it("supports calendar-day billing with a return cut-off", () => {
    const c = ctx({}, { billing_mode: "calendar_day", grace_minutes: 0 });
    const early = ok(computeQuote(c, { pickupAt: at("2027-01-12", "15:00"), returnAt: at("2027-01-14", "09:00"), pickupMode: "shop", returnMode: "shop", now: NOW }));
    expect(early.chargeable_days).toBe(2);
    const late = ok(computeQuote(c, { pickupAt: at("2027-01-12", "15:00"), returnAt: at("2027-01-14", "11:00"), pickupMode: "shop", returnMode: "shop", now: NOW }));
    expect(late.chargeable_days).toBe(3);
  });

  it("applies the better of a weekly package and a duration discount", () => {
    const c = ctx({ rules: [rule({ name: "Long rental", rule_type: "duration_discount", value: 10, min_days: 5 })] });
    const week = ok(computeQuote(c, { pickupAt: at("2027-01-12", "09:00"), returnAt: at("2027-01-19", "09:00"), pickupMode: "shop", returnMode: "shop", now: NOW }));
    expect(week.rental_amount).toBe(3150);
    expect(week.discount_amount).toBe(450); // weekly 2700 saves 450 > 10% (315)
    expect(week.total_amount).toBe(2700);
    const five = ok(computeQuote(c, { pickupAt: at("2027-01-12", "09:00"), returnAt: at("2027-01-17", "09:00"), pickupMode: "shop", returnMode: "shop", now: NOW }));
    expect(five.discount_amount).toBe(225);
  });

  it("prices delivery, collection and extras; validates zones", () => {
    const q = ok(computeQuote(ctx(), { pickupAt: at("2027-01-12", "09:00"), returnAt: at("2027-01-14", "09:00"), pickupMode: "delivery", pickupZoneId: "z1", returnMode: "delivery", returnZoneId: "z1", extras: [{ extraId: "e1", quantity: 1 }, { extraId: "e2", quantity: 5 }], now: NOW }));
    expect(q.delivery_amount).toBe(200);
    expect(q.extras_amount).toBe(100 + 240);
    expect(q.total_amount).toBe(900 + 200 + 340);
    const noZone = computeQuote(ctx(), { pickupAt: at("2027-01-12", "09:00"), returnAt: at("2027-01-14", "09:00"), pickupMode: "delivery", returnMode: "shop", now: NOW });
    expect(noZone.ok).toBe(false);
    const short = computeQuote(ctx(), { pickupAt: at("2027-01-12", "09:00"), returnAt: at("2027-01-13", "09:00"), pickupMode: "delivery", pickupZoneId: "z2", returnMode: "shop", now: NOW });
    expect(short.ok === false && short.code).toBe("ZONE_MIN_DURATION");
    const disabled = computeQuote(ctx({}, { delivery_enabled: false }), { pickupAt: at("2027-01-12", "09:00"), returnAt: at("2027-01-14", "09:00"), pickupMode: "delivery", pickupZoneId: "z1", returnMode: "shop", now: NOW });
    expect(disabled.ok === false && disabled.code).toBe("DELIVERY_UNAVAILABLE");
  });

  it("rejects invalid periods", () => {
    const c = ctx();
    const r1 = computeQuote(c, { pickupAt: at("2027-01-12", "09:00"), returnAt: at("2027-01-12", "08:00"), pickupMode: "shop", returnMode: "shop", now: NOW });
    expect(r1.ok === false && r1.code).toBe("INVALID_DATES");
    const r2 = computeQuote(c, { pickupAt: at("2027-01-10", "10:30"), returnAt: at("2027-01-12", "08:00"), pickupMode: "shop", returnMode: "shop", now: NOW });
    expect(r2.ok === false && r2.code).toBe("LEAD_TIME");
    const r3 = computeQuote(c, { pickupAt: at("2027-01-12", "09:00"), returnAt: at("2027-01-12", "15:00"), pickupMode: "shop", returnMode: "shop", now: NOW });
    expect(r3.ok === false && r3.code).toBe("MIN_DURATION");
  });

  it("reports invalid coupons without failing the quote", () => {
    const c = ctx({ coupon: { code: "OLD", discount_type: "percent", value: 10, max_discount: null, min_amount: null, min_days: null, valid_from: null, valid_to: "2026-01-01T00:00:00Z", usage_limit: null, used_count: 0, vehicle_ids: null, is_active: true } });
    const q = ok(computeQuote(c, { pickupAt: at("2027-01-12", "09:00"), returnAt: at("2027-01-14", "09:00"), pickupMode: "shop", returnMode: "shop", couponCode: "OLD", now: NOW }));
    expect(q.coupon_applied).toBeNull();
    expect(q.coupon_error).toMatch(/expired/);
    expect(q.total_amount).toBe(900);
  });

  it("applies admin adjustments and recomputes the advance", () => {
    const q = ok(computeQuote(ctx(), { pickupAt: at("2027-01-12", "09:00"), returnAt: at("2027-01-14", "09:00"), pickupMode: "shop", returnMode: "shop", now: NOW }));
    const adj = withAdjustment(q, -100, "Repeat customer", { advance_percent: 30, advance_min_amount: 200 });
    expect(adj.total_amount).toBe(800);
    expect(adj.advance_required).toBe(240);
    expect(adj.items.at(-1)?.kind).toBe("adjustment");
  });

  it("prices an extension from the current return time", () => {
    const q = ok(computeExtensionQuote(ctx(), at("2027-01-14", "09:00"), at("2027-01-15", "09:00"), NOW));
    expect(q.total_amount).toBe(450);
    expect(q.deposit_amount).toBe(0);
  });
});
