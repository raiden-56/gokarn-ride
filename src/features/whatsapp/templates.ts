import { formatDateTime, formatINR } from "@/lib/format";
import type { BusinessSettings } from "@/types/db";

export type TemplateVars = Record<string, string>;

/** Replaces {{placeholders}}; unknown placeholders are left blank. */
export function renderTemplate(body: string, vars: TemplateVars): string {
  return body.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, key: string) => vars[key] ?? "");
}

/** wa.me click-to-chat link. Opening it is NOT proof a message was sent. */
export function whatsappLink(phone: string | null | undefined, text: string): string {
  const digits = (phone ?? "").replace(/\D/g, "");
  const base = digits ? `https://wa.me/${digits}` : "https://wa.me/";
  return `${base}?text=${encodeURIComponent(text)}`;
}

export interface BookingForTemplate {
  reference: string;
  customer_name: string;
  vehicle_name: string;
  pickup_at: string;
  return_at: string;
  pickup_mode: "shop" | "delivery";
  total_amount: number;
  advance_required: number;
  deposit_amount: number;
  amount_paid: number;
  hold_expires_at?: string | null;
  delivery_address?: string | null;
}

export function bookingTemplateVars(
  b: BookingForTemplate,
  settings: Pick<BusinessSettings, "business_name" | "shop_address" | "shop_map_url" | "upi_id" | "phone">,
  siteUrl: string,
  extra: TemplateVars = {},
): TemplateVars {
  return {
    customer_name: b.customer_name,
    reference: b.reference,
    vehicle: b.vehicle_name,
    pickup: formatDateTime(b.pickup_at),
    return: formatDateTime(b.return_at),
    pickup_method: b.pickup_mode === "delivery" ? "Delivery to my stay" : "Pickup from the shop",
    total: formatINR(b.total_amount),
    advance: formatINR(b.advance_required),
    deposit: formatINR(b.deposit_amount),
    balance: formatINR(Math.max(0, b.total_amount - b.amount_paid)),
    hold_expires: b.hold_expires_at ? formatDateTime(b.hold_expires_at) : "",
    business_name: settings.business_name,
    business_phone: settings.phone,
    shop_address: settings.shop_address,
    shop_map: settings.shop_map_url,
    upi_id: settings.upi_id,
    tracking_url: `${siteUrl}/my-booking?ref=${encodeURIComponent(b.reference)}`,
    delivery_address: b.delivery_address ?? "",
    ...extra,
  };
}
