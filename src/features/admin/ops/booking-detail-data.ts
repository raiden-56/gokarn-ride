import "server-only";
import { createClient } from "@/lib/supabase/server";
import { hasMinRole, type SessionUser } from "@/lib/auth";
import { PENDING_REQUEST_STATUSES } from "@/lib/status";
import type {
  BookingItem,
  BookingNote,
  BookingPriceSnapshot,
  BookingStatusHistory,
  BusinessSettings,
  CommunicationLog,
  Customer,
  DeliveryTask,
  Payment,
  Refund,
  RentalHandover,
  RentalReturn,
  SecurityDeposit,
} from "@/types/db";
import {
  getActiveTemplates,
  getBusinessSettings,
  getProfileNames,
  getStaffOptions,
  getVehicleOptions,
  isWhatsAppCloudEnabled,
  renderBookingTemplates,
} from "./queries";
import type { BookingListRow, RenderedTemplate, StaffOption, UnitOption } from "./types";

export const BOOKING_DETAIL_SELECT =
  "*, vehicle:vehicles!bookings_vehicle_id_fkey(id,name,helmets_included), unit:fleet_units!bookings_unit_id_fkey(id,registration_number,nickname,odometer_km,color), customer:customers!bookings_customer_id_fkey(id,full_name,phone,email,verification_status,is_blocked,admin_notes)";

export type BookingDetailRow = BookingListRow & {
  vehicle: { id: string; name: string; helmets_included: number } | null;
  unit: { id: string; registration_number: string; nickname: string; odometer_km: number; color: string } | null;
  customer: Pick<Customer, "id" | "full_name" | "phone" | "email" | "verification_status" | "is_blocked" | "admin_notes"> | null;
};

export interface PricingOverrideRow {
  id: string;
  previous_total: number;
  new_total: number;
  adjustment_amount: number;
  reason: string;
  created_by: string | null;
  created_at: string;
}

export interface BookingDetailData {
  b: BookingDetailRow;
  items: BookingItem[];
  snapshots: BookingPriceSnapshot[];
  overrides: PricingOverrideRow[];
  history: BookingStatusHistory[];
  notes: BookingNote[];
  payments: Payment[];
  deposit: SecurityDeposit | null;
  refunds: Refund[];
  tasks: DeliveryTask[];
  handover: RentalHandover | null;
  ret: RentalReturn | null;
  comms: CommunicationLog[];
  settings: BusinessSettings;
  templates: RenderedTemplate[];
  staff: StaffOption[];
  names: Record<string, string>;
  zones: { id: string; name: string }[];
  extras: { id: string; name: string; max_quantity: number; price: number; per_day: boolean }[];
  vehicles: { id: string; name: string }[];
  freeUnits: UnitOption[];
  cloudEnabled: boolean;
}

export async function loadBookingDetail(id: string, user: SessionUser): Promise<BookingDetailData | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("bookings").select(BOOKING_DETAIL_SELECT).eq("id", id).maybeSingle();
  if (!data) return null;
  const b = data as unknown as BookingDetailRow;
  const isAdmin = hasMinRole(user, "admin");
  const pending = PENDING_REQUEST_STATUSES.includes(b.status);

  const [items, snapshots, overrides, history, notes, payments, deposit, refunds, tasks, handover, ret, comms, settings, templates, staff, zones, extras, vehicles, freeUnits] =
    await Promise.all([
      supabase.from("booking_items").select("*").eq("booking_id", id).order("sort_order"),
      supabase.from("booking_price_snapshots").select("*").eq("booking_id", id).order("version", { ascending: false }),
      isAdmin ? supabase.from("pricing_overrides").select("*").eq("booking_id", id).order("created_at", { ascending: false }) : Promise.resolve({ data: [] }),
      supabase.from("booking_status_history").select("*").eq("booking_id", id).order("created_at", { ascending: false }),
      supabase.from("booking_notes").select("*").eq("booking_id", id).order("created_at", { ascending: false }),
      supabase.from("payments").select("*").eq("booking_id", id).order("paid_at", { ascending: false }),
      supabase.from("security_deposits").select("*").eq("booking_id", id).maybeSingle(),
      supabase.from("refunds").select("*").eq("booking_id", id).order("created_at", { ascending: false }),
      supabase.from("delivery_tasks").select("*").eq("booking_id", id).order("scheduled_at"),
      supabase.from("rental_handover").select("*").eq("booking_id", id).maybeSingle(),
      supabase.from("rental_returns").select("*").eq("booking_id", id).maybeSingle(),
      supabase.from("communication_logs").select("*").eq("booking_id", id).order("created_at", { ascending: false }).limit(50),
      getBusinessSettings(supabase),
      getActiveTemplates(supabase),
      getStaffOptions(supabase),
      supabase.from("delivery_zones").select("id, name").order("sort_order"),
      supabase.from("rental_extras").select("id, name, max_quantity, price, per_day").order("sort_order"),
      isAdmin ? getVehicleOptions(supabase) : Promise.resolve([]),
      isAdmin && pending
        ? supabase.rpc("get_available_units", { p_vehicle_id: b.vehicle_id, p_start: b.pickup_at, p_end: b.return_at, p_exclude_booking: id })
        : Promise.resolve({ data: [] }),
    ]);

  const itemRows = (items.data ?? []) as BookingItem[];
  const depositRow = (deposit.data ?? null) as SecurityDeposit | null;
  const extension = itemRows.filter((i) => i.kind === "extension").reduce((n, i) => n + Number(i.amount), 0);
  const refundAmount = depositRow ? Number(depositRow.refund_amount) || Math.max(0, Number(depositRow.amount_collected) - Number(depositRow.deduction_amount)) : 0;

  const historyRows = (history.data ?? []) as BookingStatusHistory[];
  const noteRows = (notes.data ?? []) as BookingNote[];
  const paymentRows = (payments.data ?? []) as Payment[];
  const commRows = (comms.data ?? []) as CommunicationLog[];
  const snapRows = (snapshots.data ?? []) as BookingPriceSnapshot[];
  const overrideRows = (overrides.data ?? []) as PricingOverrideRow[];
  const handoverRow = (handover.data ?? null) as RentalHandover | null;
  const returnRow = (ret.data ?? null) as RentalReturn | null;

  const names = await getProfileNames(supabase, [
    ...historyRows.map((h) => h.changed_by),
    ...noteRows.map((n) => n.author_id),
    ...paymentRows.flatMap((p) => [p.recorded_by, p.verified_by]),
    ...commRows.map((c) => c.created_by),
    ...snapRows.map((s) => s.created_by),
    ...overrideRows.map((o) => o.created_by),
    handoverRow?.staff_id,
    returnRow?.staff_id,
    b.assigned_staff_id,
    b.approved_by,
    b.created_by,
  ]);

  return {
    b,
    items: itemRows,
    snapshots: snapRows,
    overrides: overrideRows,
    history: historyRows,
    notes: noteRows,
    payments: paymentRows,
    deposit: depositRow,
    refunds: (refunds.data ?? []) as Refund[],
    tasks: (tasks.data ?? []) as DeliveryTask[],
    handover: handoverRow,
    ret: returnRow,
    comms: commRows,
    settings,
    templates: renderBookingTemplates(b, templates, settings, { extensionAmount: extension, refundAmount }),
    staff,
    names,
    zones: (zones.data ?? []) as { id: string; name: string }[],
    extras: (extras.data ?? []) as BookingDetailData["extras"],
    vehicles: vehicles as { id: string; name: string }[],
    freeUnits: ((freeUnits.data ?? []) as UnitOption[]).map((u) => ({ id: u.id, registration_number: u.registration_number, nickname: u.nickname, color: u.color })),
    cloudEnabled: isWhatsAppCloudEnabled(),
  };
}
