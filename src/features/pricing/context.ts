import "server-only";
import { cache } from "react";
import { createAdminClient } from "@/lib/supabase/admin";
import { addDaysToKey } from "@/lib/time";
import type { BusinessSettings, Vehicle } from "@/types/db";
import type { Coupon, QuoteContext } from "./types";

/** Business settings (public, non-secret). Cached per request. */
export const getSettings = cache(async (): Promise<BusinessSettings> => {
  const { data, error } = await createAdminClient().from("business_settings").select("*").eq("id", 1).single();
  if (error || !data) throw new Error(`Business settings missing: ${error?.message}`);
  return data as BusinessSettings;
});

export function toPricingSettings(s: BusinessSettings): QuoteContext["settings"] {
  return {
    timezone: s.timezone,
    billing_mode: s.billing_mode,
    grace_minutes: s.grace_minutes,
    partial_day_mode: s.partial_day_mode,
    half_day_max_hours: s.half_day_max_hours,
    calendar_day_cutoff: s.calendar_day_cutoff,
    min_rental_hours: s.min_rental_hours,
    max_rental_days: s.max_rental_days,
    min_lead_minutes: s.min_lead_minutes,
    quotation_validity_hours: s.quotation_validity_hours,
    advance_percent: Number(s.advance_percent),
    advance_min_amount: Number(s.advance_min_amount),
    delivery_enabled: s.delivery_enabled,
    delivery_min_hours: s.delivery_min_hours,
  };
}

const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));

/**
 * Loads everything the engine needs to price one vehicle between two local
 * dates, straight from the database (prices are never taken from the client).
 */
export async function loadQuoteContext(
  vehicleId: string,
  fromKey: string,
  toKey: string,
  couponCode?: string | null,
  opts: { includeUnpublished?: boolean } = {},
): Promise<{ ctx: QuoteContext; vehicle: Vehicle } | null> {
  const db = createAdminClient();
  let vq = db.from("vehicles").select("*").eq("id", vehicleId).is("archived_at", null);
  if (!opts.includeUnpublished) vq = vq.eq("is_published", true);
  const [settings, vehicleRes, rulesRes, calRes, zonesRes, extrasRes, couponRes] = await Promise.all([
    getSettings(),
    vq.maybeSingle(),
    db.from("pricing_rules").select("*").neq("status", "archived").eq("is_active", true).or(`vehicle_id.is.null,vehicle_id.eq.${vehicleId}`),
    db.from("pricing_calendar").select("vehicle_id,date,price,category,label,promotion").eq("vehicle_id", vehicleId)
      .gte("date", addDaysToKey(fromKey, -1)).lte("date", addDaysToKey(toKey, 1)),
    db.from("delivery_zones").select("id,name,delivery_fee,collection_fee,min_rental_hours,is_active").eq("is_active", true),
    db.from("rental_extras").select("id,name,price,per_day,max_quantity,is_active").eq("is_active", true),
    couponCode
      ? db.from("coupons").select("*").eq("code", couponCode.trim().toUpperCase()).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);
  for (const r of [vehicleRes, rulesRes, calRes, zonesRes, extrasRes]) if (r.error) throw new Error(r.error.message);
  const vehicle = vehicleRes.data as Vehicle | null;
  if (!vehicle) return null;

  const coupon = couponRes.data as (Coupon & { value: number }) | null;
  const ctx: QuoteContext = {
    vehicle: {
      id: vehicle.id,
      name: vehicle.name,
      base_daily_rate: Number(vehicle.base_daily_rate),
      hourly_rate: num(vehicle.hourly_rate),
      weekly_rate: num(vehicle.weekly_rate),
      monthly_rate: num(vehicle.monthly_rate),
      security_deposit: Number(vehicle.security_deposit),
      min_rental_hours: vehicle.min_rental_hours,
    },
    settings: toPricingSettings(settings),
    rules: (rulesRes.data ?? []).map((r) => ({ ...r, value: Number(r.value) })),
    calendar: (calRes.data ?? []).map((c) => ({ ...c, price: Number(c.price) })),
    zones: (zonesRes.data ?? []).map((z) => ({ ...z, delivery_fee: Number(z.delivery_fee), collection_fee: Number(z.collection_fee) })),
    extras: (extrasRes.data ?? []).map((e) => ({ ...e, price: Number(e.price) })),
    coupon: coupon
      ? {
          ...coupon,
          value: Number(coupon.value),
          max_discount: num(coupon.max_discount),
          min_amount: num(coupon.min_amount),
        }
      : null,
  };
  return { ctx, vehicle };
}

/** Number of free units of a vehicle for a period (holds, reservations, rentals and maintenance block units). */
export async function countAvailableUnits(vehicleId: string, pickupAt: Date, returnAt: Date, excludeBookingId?: string) {
  const { data, error } = await createAdminClient().rpc("get_available_units", {
    p_vehicle_id: vehicleId,
    p_start: pickupAt.toISOString(),
    p_end: returnAt.toISOString(),
    p_exclude_booking: excludeBookingId ?? null,
  });
  if (error) throw new Error(error.message);
  return (data as unknown[]).length;
}
