import "server-only";
import { cache } from "react";
import { createPublicClient } from "@/lib/supabase/public";
import { createAdminClient } from "@/lib/supabase/admin";
import { resolveDailyRate } from "@/features/pricing/engine";
import { addDaysToKey, todayKey } from "@/lib/time";
import type {
  BusinessSettings, DeliveryZone, Destination, DestinationImage, Faq, GalleryImage, RentalExtra, Review,
  SightseeingRoute, TrustPoint, Vehicle, VehicleCategory, VehicleImage,
} from "@/types/db";
import type { PricingRule } from "@/features/pricing/types";

export type VehicleWithMedia = Vehicle & { images: VehicleImage[]; category: VehicleCategory | null };

export interface VehicleListItem extends VehicleWithMedia {
  /** Today's daily rate from the live pricing engine (calendar > rules > base). */
  today_rate: number;
  today_category: string;
  /** Units not inactive/archived. */
  total_units: number;
  /** Units free for the next 24 hours. */
  available_now: number;
}

export const getSiteSettings = cache(async (): Promise<BusinessSettings> => {
  const { data, error } = await createPublicClient().from("business_settings").select("*").eq("id", 1).single();
  if (error) throw new Error(error.message);
  return data as BusinessSettings;
});

const vehicleSelect = "*, images:vehicle_images(*), category:vehicle_categories(*)";

function sortImages<T extends { images: VehicleImage[] }>(v: T): T {
  return { ...v, images: [...(v.images ?? [])].sort((a, b) => Number(b.is_primary) - Number(a.is_primary) || a.sort_order - b.sort_order) };
}

/** Published vehicles with today's live rate and current availability. */
export const getVehicles = cache(async (opts: { featuredOnly?: boolean } = {}): Promise<VehicleListItem[]> => {
  let q = createPublicClient().from("vehicles").select(vehicleSelect).eq("is_published", true).is("archived_at", null).order("display_order");
  if (opts.featuredOnly) q = q.eq("is_featured", true);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  const vehicles = (data as VehicleWithMedia[]).map(sortImages);
  if (vehicles.length === 0) return [];

  const admin = createAdminClient();
  const today = todayKey();
  const now = new Date();
  const [rules, calendar, summary] = await Promise.all([
    admin.from("pricing_rules").select("*").eq("status", "published").eq("is_active", true),
    admin.from("pricing_calendar").select("vehicle_id,date,price,category,label,promotion").eq("date", today),
    admin.rpc("vehicle_availability_summary", { p_start: now.toISOString(), p_end: new Date(now.getTime() + 86_400_000).toISOString() }),
  ]);
  const ruleRows = ((rules.data ?? []) as PricingRule[]).map((r) => ({ ...r, value: Number(r.value) }));
  const cal = (calendar.data ?? []).map((c) => ({ ...c, price: Number(c.price) }));
  const avail = new Map(((summary.data ?? []) as { vehicle_id: string; total_units: number; available_units: number }[]).map((r) => [r.vehicle_id, r]));

  return vehicles.map((v) => {
    const r = resolveDailyRate(
      { id: v.id, name: v.name, base_daily_rate: Number(v.base_daily_rate), hourly_rate: null, weekly_rate: null, monthly_rate: null, security_deposit: 0, min_rental_hours: null },
      today, ruleRows, cal, now,
    );
    const a = avail.get(v.id);
    return { ...v, today_rate: r.rate, today_category: r.category, total_units: a?.total_units ?? 0, available_now: a?.available_units ?? 0 };
  });
});

export const getVehicleBySlug = cache(async (slug: string): Promise<VehicleListItem | null> => {
  const all = await getVehicles();
  return all.find((v) => v.slug === slug) ?? null;
});

/** Next N days of live daily rates for a vehicle (for the price calendar strip). */
export async function getUpcomingRates(vehicleId: string, days = 14) {
  const admin = createAdminClient();
  const start = todayKey();
  const end = addDaysToKey(start, days - 1);
  const [{ data: v }, rules, calendar] = await Promise.all([
    admin.from("vehicles").select("id,name,base_daily_rate").eq("id", vehicleId).single(),
    admin.from("pricing_rules").select("*").eq("status", "published").eq("is_active", true),
    admin.from("pricing_calendar").select("vehicle_id,date,price,category,label,promotion").eq("vehicle_id", vehicleId).gte("date", start).lte("date", end),
  ]);
  if (!v) return [];
  const ruleRows = ((rules.data ?? []) as PricingRule[]).map((r) => ({ ...r, value: Number(r.value) }));
  const cal = (calendar.data ?? []).map((c) => ({ ...c, price: Number(c.price) }));
  const now = new Date();
  return Array.from({ length: days }, (_, i) => {
    const date = addDaysToKey(start, i);
    const r = resolveDailyRate(
      { id: v.id, name: v.name, base_daily_rate: Number(v.base_daily_rate), hourly_rate: null, weekly_rate: null, monthly_rate: null, security_deposit: 0, min_rental_hours: null },
      date, ruleRows, cal, now,
    );
    return { date, rate: r.rate, category: r.category, label: r.rule_name ?? r.promotion ?? null };
  });
}

export const getCategories = cache(async () => {
  const { data } = await createPublicClient().from("vehicle_categories").select("*").order("sort_order");
  return (data ?? []) as VehicleCategory[];
});

export const getDeliveryZones = cache(async () => {
  const { data } = await createPublicClient().from("delivery_zones").select("*").eq("is_active", true).order("sort_order");
  return (data ?? []) as DeliveryZone[];
});

export const getRentalExtras = cache(async () => {
  const { data } = await createPublicClient().from("rental_extras").select("*").eq("is_active", true).order("sort_order");
  return (data ?? []) as RentalExtra[];
});

export const getDestinations = cache(async () => {
  const { data } = await createPublicClient().from("destinations").select("*").eq("is_published", true).order("display_order");
  return (data ?? []) as Destination[];
});

export const getDestination = cache(async (slug: string) => {
  const { data } = await createPublicClient().from("destinations").select("*, images:destination_images(*)").eq("slug", slug).eq("is_published", true).maybeSingle();
  return data as (Destination & { images: DestinationImage[] }) | null;
});

export const getRoutes = cache(async () => {
  const { data } = await createPublicClient().from("sightseeing_routes").select("*").eq("is_published", true).order("display_order");
  return (data ?? []) as SightseeingRoute[];
});

export const getRoute = cache(async (slug: string) => {
  const { data } = await createPublicClient().from("sightseeing_routes").select("*").eq("slug", slug).eq("is_published", true).maybeSingle();
  return data as SightseeingRoute | null;
});

export const getFaqs = cache(async () => {
  const { data } = await createPublicClient().from("faqs").select("*").eq("is_published", true).order("sort_order");
  return (data ?? []) as Faq[];
});

export const getTrustPoints = cache(async () => {
  const { data } = await createPublicClient().from("trust_points").select("*").eq("is_published", true).order("sort_order");
  return (data ?? []) as TrustPoint[];
});

export const getGallery = cache(async () => {
  const { data } = await createPublicClient().from("gallery_images").select("*").eq("is_published", true).order("sort_order");
  return (data ?? []) as GalleryImage[];
});

/** Only genuine, admin-approved reviews. Returns an empty list when there are none. */
export const getPublishedReviews = cache(async () => {
  const { data } = await createPublicClient().from("reviews").select("*").eq("is_published", true).order("submitted_at", { ascending: false });
  return (data ?? []) as Review[];
});
