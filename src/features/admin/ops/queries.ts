import "server-only";
import { createClient } from "@/lib/supabase/server";
import { cloudApiEnabled } from "@/features/whatsapp/cloud-api";
import { bookingTemplateVars, renderTemplate } from "@/features/whatsapp/templates";
import { siteUrl } from "@/lib/env";
import { formatDateTime, formatINR } from "@/lib/format";
import { addDaysToKey, zonedDateTime } from "@/lib/time";
import type { BusinessSettings, Profile, WhatsappTemplate } from "@/types/db";
import type { BookingListRow, RenderedTemplate, StaffOption } from "./types";

type Supabase = Awaited<ReturnType<typeof createClient>>;

export const BOOKING_LIST_SELECT =
  "*, vehicle:vehicles!bookings_vehicle_id_fkey(id,name), unit:fleet_units!bookings_unit_id_fkey(id,registration_number,nickname)";

/** True when the optional WhatsApp Business Cloud API is configured (server-only check). */
export function isWhatsAppCloudEnabled(): boolean {
  try {
    return cloudApiEnabled();
  } catch {
    return false;
  }
}

/** UTC instants bounding a business-time (IST) day. */
export function dayBounds(dateKey: string) {
  return {
    start: zonedDateTime(dateKey, "00:00").toISOString(),
    end: zonedDateTime(addDaysToKey(dateKey, 1), "00:00").toISOString(),
  };
}

export async function getBusinessSettings(supabase: Supabase): Promise<BusinessSettings> {
  const { data } = await supabase.from("business_settings").select("*").eq("id", 1).single();
  return data as BusinessSettings;
}

export async function getStaffOptions(supabase: Supabase): Promise<StaffOption[]> {
  const { data } = await supabase
    .from("profiles")
    .select("id, full_name, email, role")
    .in("role", ["staff", "admin", "super_admin"])
    .eq("is_active", true)
    .order("full_name");
  return ((data ?? []) as Pick<Profile, "id" | "full_name" | "email" | "role">[]).map((p) => ({
    id: p.id,
    full_name: p.full_name || p.email || "Unnamed",
    role: p.role,
  }));
}

/** Map of profile id -> display name for a set of ids (profiles are readable by staff). */
export async function getProfileNames(supabase: Supabase, ids: (string | null | undefined)[]): Promise<Record<string, string>> {
  const unique = [...new Set(ids.filter((x): x is string => !!x))];
  if (unique.length === 0) return {};
  const { data } = await supabase.from("profiles").select("id, full_name, email").in("id", unique);
  return Object.fromEntries(((data ?? []) as Pick<Profile, "id" | "full_name" | "email">[]).map((p) => [p.id, p.full_name || p.email || "User"]));
}

export async function getVehicleOptions(supabase: Supabase) {
  const { data } = await supabase.from("vehicles").select("id, name, is_published").is("archived_at", null).order("display_order").order("name");
  return (data ?? []) as { id: string; name: string; is_published: boolean }[];
}

export async function getActiveTemplates(supabase: Supabase): Promise<WhatsappTemplate[]> {
  const { data } = await supabase.from("whatsapp_templates").select("*").eq("is_active", true).order("name");
  return (data ?? []) as WhatsappTemplate[];
}

export const TEMPLATE_ORDER = [
  "request_received",
  "quotation_sent",
  "booking_approved",
  "advance_reminder",
  "booking_confirmed",
  "delivery_confirmation",
  "pickup_instructions",
  "rental_extension",
  "return_reminder",
  "deposit_refund",
  "booking_cancelled",
];

/** Renders WhatsApp templates for one booking with all known variables. */
export function renderBookingTemplates(
  booking: BookingListRow,
  templates: WhatsappTemplate[],
  settings: BusinessSettings,
  extra: { extensionAmount?: number; refundAmount?: number } = {},
  only?: string[],
): RenderedTemplate[] {
  const d = booking.delivery_details;
  const vars = bookingTemplateVars(
    {
      reference: booking.reference,
      customer_name: booking.customer_snapshot?.full_name ?? "",
      vehicle_name: booking.vehicle?.name ?? "",
      pickup_at: booking.pickup_at,
      return_at: booking.return_at,
      pickup_mode: booking.pickup_mode,
      total_amount: Number(booking.total_amount),
      advance_required: Number(booking.advance_required),
      deposit_amount: Number(booking.deposit_amount),
      amount_paid: Number(booking.amount_paid),
      hold_expires_at: booking.hold_expires_at,
      delivery_address: d ? [d.hotel_name, d.address].filter(Boolean).join(", ") : null,
    },
    settings,
    siteUrl,
    {
      new_return: formatDateTime(booking.return_at),
      extension_amount: formatINR(extra.extensionAmount ?? 0),
      refund_amount: formatINR(extra.refundAmount ?? 0),
    },
  );
  return templates
    .filter((t) => !only || only.includes(t.key))
    .sort((a, b) => {
      const ia = TEMPLATE_ORDER.indexOf(a.key);
      const ib = TEMPLATE_ORDER.indexOf(b.key);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
    })
    .map((t) => ({ key: t.key, name: t.name, body: renderTemplate(t.body, vars) }));
}

/** Escapes a user search term for a PostgREST `or()` ilike filter. */
export function searchTerm(raw: string | undefined | null): string {
  return (raw ?? "").replace(/[%*,()\\:."']/g, " ").trim().slice(0, 60);
}

export function firstParam(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}
