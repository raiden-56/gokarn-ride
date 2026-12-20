import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { CalendarEntry, PricingRule } from "@/features/pricing/types";
import type { BusinessSettings, DeliveryZone, PricingRuleRow, RentalExtra, Vehicle } from "@/types/db";
import { toCalendarEntry, toPricingRule } from "./mappers";

export type PricingVehicleRow = Pick<
  Vehicle,
  "id" | "name" | "slug" | "base_daily_rate" | "hourly_rate" | "weekly_rate" | "monthly_rate" | "security_deposit" | "min_rental_hours" | "is_published" | "display_order"
>;

const VEHICLE_COLS = "id,name,slug,base_daily_rate,hourly_rate,weekly_rate,monthly_rate,security_deposit,min_rental_hours,is_published,display_order";

/** Vehicles, non-archived rules and calendar prices between two date keys (inclusive). */
export async function loadPricingData(fromKey: string, toKey: string, vehicleId?: string | null) {
  const supabase = await createClient();
  let cal = supabase.from("pricing_calendar").select("vehicle_id,date,price,category,label,promotion").gte("date", fromKey).lte("date", toKey);
  if (vehicleId) cal = cal.eq("vehicle_id", vehicleId);
  const [vehicles, rules, calendar] = await Promise.all([
    supabase.from("vehicles").select(VEHICLE_COLS).is("archived_at", null).order("display_order").order("name"),
    supabase.from("pricing_rules").select("*").neq("status", "archived").order("priority", { ascending: false }),
    cal.limit(5000),
  ]);
  if (vehicles.error) throw new Error(vehicles.error.message);
  return {
    vehicles: ((vehicles.data ?? []) as PricingVehicleRow[]).map((v) => ({
      ...v,
      base_daily_rate: Number(v.base_daily_rate),
      security_deposit: Number(v.security_deposit),
    })),
    rules: (rules.data ?? []).map(toPricingRule) as PricingRule[],
    calendar: (calendar.data ?? []).map(toCalendarEntry) as CalendarEntry[],
  };
}

export async function loadAllRules(): Promise<PricingRuleRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("pricing_rules").select("*").order("status").order("priority", { ascending: false }).order("created_at");
  if (error) throw new Error(error.message);
  return ((data ?? []) as PricingRuleRow[]).map((r) => ({ ...r, value: Number(r.value) }));
}

export async function loadBillingSettings() {
  const supabase = await createClient();
  const { data } = await supabase
    .from("business_settings")
    .select(
      "billing_mode,grace_minutes,partial_day_mode,half_day_max_hours,calendar_day_cutoff,min_rental_hours,max_rental_days,late_fee_per_hour,late_fee_cap_per_day,advance_percent,advance_min_amount,turnaround_minutes,quotation_validity_hours,hold_expiry_hours,delivery_enabled",
    )
    .eq("id", 1)
    .single();
  return data as Pick<
    BusinessSettings,
    | "billing_mode"
    | "grace_minutes"
    | "partial_day_mode"
    | "half_day_max_hours"
    | "calendar_day_cutoff"
    | "min_rental_hours"
    | "max_rental_days"
    | "late_fee_per_hour"
    | "late_fee_cap_per_day"
    | "advance_percent"
    | "advance_min_amount"
    | "turnaround_minutes"
    | "quotation_validity_hours"
    | "hold_expiry_hours"
    | "delivery_enabled"
  > | null;
}

export async function loadZonesAndExtras() {
  const supabase = await createClient();
  const [zones, extras] = await Promise.all([
    supabase.from("delivery_zones").select("*").order("sort_order").order("name"),
    supabase.from("rental_extras").select("*").order("sort_order").order("name"),
  ]);
  return {
    zones: ((zones.data ?? []) as DeliveryZone[]).map((z) => ({ ...z, delivery_fee: Number(z.delivery_fee), collection_fee: Number(z.collection_fee) })),
    extras: ((extras.data ?? []) as RentalExtra[]).map((e) => ({ ...e, price: Number(e.price) })),
  };
}
