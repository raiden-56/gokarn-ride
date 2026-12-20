import type { Booking, PaymentKind, PaymentMethod } from "@/types/db";

/** Booking row with the vehicle and assigned unit embedded (see BOOKING_LIST_SELECT). */
export type BookingListRow = Booking & {
  vehicle: { id: string; name: string } | null;
  unit: { id: string; registration_number: string; nickname: string } | null;
};

export interface Option {
  value: string;
  label: string;
}

export interface StaffOption {
  id: string;
  full_name: string;
  role: string;
}

export interface UnitOption {
  id: string;
  registration_number: string;
  nickname: string;
  color?: string;
  odometer_km?: number;
}

export interface RenderedTemplate {
  key: string;
  name: string;
  body: string;
}

export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  cash: "Cash",
  upi: "UPI",
  bank_transfer: "Bank transfer",
  card: "Card",
  other: "Other",
};

export const PAYMENT_KIND_LABEL: Record<PaymentKind, string> = {
  advance: "Advance",
  balance: "Balance",
  full: "Full payment",
  extra_charge: "Extra charges",
};

export const SOURCE_LABEL: Record<Booking["source"], string> = {
  web: "Website",
  admin: "Admin",
  phone: "Phone",
  whatsapp: "WhatsApp",
  walk_in: "Walk-in",
};

export const FUEL_LEVELS = [
  { value: "empty", label: "Empty" },
  { value: "quarter", label: "¼" },
  { value: "half", label: "½" },
  { value: "three_quarter", label: "¾" },
  { value: "full", label: "Full" },
] as const;

export const FUEL_LABEL: Record<string, string> = Object.fromEntries(FUEL_LEVELS.map((f) => [f.value, f.label]));
