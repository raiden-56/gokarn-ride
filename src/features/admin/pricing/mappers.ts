// Pure helpers shared by server pages and client pricing screens. Prices are
// always resolved with the one pricing engine (src/features/pricing/engine.ts).
import { resolveDailyRate, type ResolvedRate } from "@/features/pricing/engine";
import type { CalendarEntry, PricingRule, PricingVehicle } from "@/features/pricing/types";
import type { Vehicle } from "@/types/db";

export function toPricingVehicle(v: Pick<Vehicle, "id" | "name" | "base_daily_rate" | "hourly_rate" | "weekly_rate" | "monthly_rate" | "security_deposit" | "min_rental_hours">): PricingVehicle {
  const n = (x: number | null) => (x === null || x === undefined ? null : Number(x));
  return {
    id: v.id,
    name: v.name,
    base_daily_rate: Number(v.base_daily_rate),
    hourly_rate: n(v.hourly_rate),
    weekly_rate: n(v.weekly_rate),
    monthly_rate: n(v.monthly_rate),
    security_deposit: Number(v.security_deposit),
    min_rental_hours: v.min_rental_hours,
  };
}

export function toPricingRule(r: Record<string, unknown>): PricingRule {
  return { ...(r as unknown as PricingRule), value: Number(r.value), priority: Number(r.priority ?? 0) };
}

export function toCalendarEntry(c: Record<string, unknown>): CalendarEntry {
  return {
    vehicle_id: String(c.vehicle_id),
    date: String(c.date),
    price: Number(c.price),
    category: String(c.category ?? "custom"),
    label: String(c.label ?? ""),
    promotion: String(c.promotion ?? ""),
  };
}

export const CALENDAR_CATEGORIES = ["weekday", "weekend", "festival", "holiday", "season", "demand", "custom"] as const;
export type CalendarCategory = (typeof CALENDAR_CATEGORIES)[number];

export const CATEGORY_LABEL: Record<string, string> = {
  standard: "Standard",
  weekday: "Weekday",
  weekend: "Weekend",
  festival: "Festival",
  holiday: "Holiday",
  season: "Season",
  demand: "High demand",
  custom: "Custom",
  "long weekend": "Long weekend",
};

/** Calm, brand-consistent colour hints per pricing category. */
export const CATEGORY_CHIP: Record<string, string> = {
  standard: "bg-muted text-muted-foreground",
  weekday: "bg-muted text-foreground/80",
  weekend: "bg-coral/10 text-coral",
  festival: "bg-gold/20 text-[#7a5523] dark:text-gold",
  holiday: "bg-gold/20 text-[#7a5523] dark:text-gold",
  season: "bg-primary/10 text-primary",
  demand: "bg-coral/15 text-coral",
  custom: "bg-primary/10 text-primary",
  "long weekend": "bg-coral/10 text-coral",
};

export type BulkMode = "fixed" | "percent" | "flat";

/** New price for a bulk operation, based on the current effective rate. */
export function applyBulk(current: number, mode: BulkMode, value: number): number {
  const next = mode === "fixed" ? value : mode === "percent" ? current * (1 + value / 100) : current + value;
  return Math.max(0, Math.round(next));
}

export function effectiveRate(
  vehicle: PricingVehicle,
  dateKey: string,
  rules: PricingRule[],
  calendar: CalendarEntry[],
  now: Date,
  preview = false,
): ResolvedRate {
  return resolveDailyRate(vehicle, dateKey, rules, calendar, now, preview);
}
