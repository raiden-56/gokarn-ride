import "server-only";
import { createClient } from "@/lib/supabase/server";
import { todayKey } from "@/lib/time";
import { resolveDailyRate, type ResolvedRate } from "@/features/pricing/engine";
import { toCalendarEntry, toPricingRule, toPricingVehicle } from "@/features/admin/pricing/mappers";
import type {
  Booking,
  FleetUnit,
  MaintenanceBlock,
  UnitStatus,
  Vehicle,
  VehicleCategory,
  VehicleImage,
} from "@/types/db";

export interface FleetVehicleRow {
  vehicle: Vehicle;
  image: string | null;
  units: number;
  statusCounts: Partial<Record<UnitStatus, number>>;
  today: ResolvedRate;
}

/** Vehicles with photo, unit status counts and today's live price. */
export async function getFleetOverview(opts: { archived?: boolean } = {}) {
  const supabase = await createClient();
  const today = todayKey();
  let vq = supabase.from("vehicles").select("*").order("display_order").order("name");
  vq = opts.archived ? vq.not("archived_at", "is", null) : vq.is("archived_at", null);
  const [vehicles, images, live, rules, cal] = await Promise.all([
    vq,
    supabase.from("vehicle_images").select("vehicle_id,url,is_primary,sort_order").order("is_primary", { ascending: false }).order("sort_order"),
    supabase.from("fleet_unit_live_status").select("unit_id,vehicle_id,live_status"),
    supabase.from("pricing_rules").select("*").neq("status", "archived").eq("is_active", true),
    supabase.from("pricing_calendar").select("vehicle_id,date,price,category,label,promotion").eq("date", today),
  ]);
  if (vehicles.error) throw new Error(vehicles.error.message);
  const firstImage = new Map<string, string>();
  for (const i of (images.data ?? []) as VehicleImage[]) if (!firstImage.has(i.vehicle_id)) firstImage.set(i.vehicle_id, i.url);
  const ruleRows = (rules.data ?? []).map(toPricingRule);
  const calRows = (cal.data ?? []).map(toCalendarEntry);
  const now = new Date();
  const rows: FleetVehicleRow[] = ((vehicles.data ?? []) as Vehicle[]).map((v) => {
    const statusCounts: Partial<Record<UnitStatus, number>> = {};
    let units = 0;
    for (const u of (live.data ?? []) as { vehicle_id: string; live_status: UnitStatus }[]) {
      if (u.vehicle_id !== v.id) continue;
      units++;
      statusCounts[u.live_status] = (statusCounts[u.live_status] ?? 0) + 1;
    }
    return {
      vehicle: v,
      image: firstImage.get(v.id) ?? null,
      units,
      statusCounts,
      today: resolveDailyRate(toPricingVehicle(v), today, ruleRows, calRows, now),
    };
  });
  return rows;
}

export async function getCategories(): Promise<VehicleCategory[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("vehicle_categories").select("*").order("sort_order");
  return (data ?? []) as VehicleCategory[];
}

export interface UnitDetail {
  unit: FleetUnit;
  liveStatus: UnitStatus;
  nextBookingAt: string | null;
  maintenance: MaintenanceBlock[];
  history: Pick<Booking, "id" | "reference" | "status" | "pickup_at" | "return_at" | "customer_snapshot" | "total_amount">[];
  lastReading: { odometer_km: number; fuel_level: string; at: string; source: "handover" | "return" } | null;
}

export async function getVehicleDetail(id: string) {
  const supabase = await createClient();
  const today = todayKey();
  const [vehicle, images, units, live, rules, cal] = await Promise.all([
    supabase.from("vehicles").select("*").eq("id", id).maybeSingle(),
    supabase.from("vehicle_images").select("*").eq("vehicle_id", id).order("sort_order"),
    supabase.from("fleet_units").select("*").eq("vehicle_id", id).order("archived_at", { nullsFirst: true }).order("registration_number"),
    supabase.from("fleet_unit_live_status").select("*").eq("vehicle_id", id),
    supabase.from("pricing_rules").select("*").neq("status", "archived").eq("is_active", true),
    supabase.from("pricing_calendar").select("vehicle_id,date,price,category,label,promotion").eq("vehicle_id", id).eq("date", today),
  ]);
  if (!vehicle.data) return null;
  const v = vehicle.data as Vehicle;
  const unitRows = (units.data ?? []) as FleetUnit[];
  const unitIds = unitRows.map((u) => u.id);

  const [maint, bookings, handovers, returns] = unitIds.length
    ? await Promise.all([
        supabase.from("maintenance_blocks").select("*").in("unit_id", unitIds).order("starts_at", { ascending: false }),
        supabase
          .from("bookings")
          .select("id,reference,status,pickup_at,return_at,customer_snapshot,total_amount,unit_id")
          .in("unit_id", unitIds)
          .order("pickup_at", { ascending: false })
          .limit(200),
        supabase.from("rental_handover").select("unit_id,odometer_km,fuel_level,handed_over_at").in("unit_id", unitIds),
        supabase.from("rental_returns").select("unit_id,odometer_km,fuel_level,returned_at").in("unit_id", unitIds),
      ])
    : [{ data: [] }, { data: [] }, { data: [] }, { data: [] }];

  const liveMap = new Map(
    ((live.data ?? []) as { unit_id: string; live_status: UnitStatus; next_booking_at: string | null }[]).map((l) => [l.unit_id, l]),
  );

  const unitDetails: UnitDetail[] = unitRows.map((u) => {
    const readings = [
      ...((handovers.data ?? []) as { unit_id: string; odometer_km: number; fuel_level: string; handed_over_at: string }[])
        .filter((h) => h.unit_id === u.id)
        .map((h) => ({ odometer_km: h.odometer_km, fuel_level: h.fuel_level, at: h.handed_over_at, source: "handover" as const })),
      ...((returns.data ?? []) as { unit_id: string; odometer_km: number; fuel_level: string; returned_at: string }[])
        .filter((r) => r.unit_id === u.id)
        .map((r) => ({ odometer_km: r.odometer_km, fuel_level: r.fuel_level, at: r.returned_at, source: "return" as const })),
    ].sort((a, b) => b.at.localeCompare(a.at));
    const l = liveMap.get(u.id);
    return {
      unit: u,
      liveStatus: u.archived_at ? "inactive" : (l?.live_status ?? u.status),
      nextBookingAt: l?.next_booking_at ?? null,
      maintenance: ((maint.data ?? []) as MaintenanceBlock[]).filter((m) => m.unit_id === u.id),
      history: ((bookings.data ?? []) as (UnitDetail["history"][number] & { unit_id: string })[]).filter((b) => b.unit_id === u.id),
      lastReading: readings[0] ?? null,
    };
  });

  return {
    vehicle: v,
    images: (images.data ?? []) as VehicleImage[],
    units: unitDetails,
    today: resolveDailyRate(toPricingVehicle(v), today, (rules.data ?? []).map(toPricingRule), (cal.data ?? []).map(toCalendarEntry), new Date()),
  };
}
