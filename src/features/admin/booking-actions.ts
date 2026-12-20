"use server";

// Server actions for booking operations. Every action authenticates the
// caller, then calls a SECURITY DEFINER database function with the user's
// own session, so the database enforces roles and does the work atomically.

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { assertPermission, assertRole } from "@/lib/auth";
import { check, runAction, type ActionResult } from "@/lib/action";
import { createClient } from "@/lib/supabase/server";
import { normalizePhone } from "@/lib/format";
import { localDateKey, zonedDateTime } from "@/lib/time";
import { computeExtensionQuote } from "@/features/pricing/engine";
import { getSettings, loadQuoteContext } from "@/features/pricing/context";
import { priceRequest, quoteToRpc } from "@/features/booking/server";
import { quoteInputSchema } from "@/features/booking/schemas";
import { cloudApiEnabled, sendWhatsAppText } from "@/features/whatsapp/cloud-api";
import type { Booking, BookingItem } from "@/types/db";

const uuid = z.uuid();
const reason = z.string().trim().min(3, "Please give a reason");

function refresh(bookingId?: string) {
  revalidatePath("/admin", "layout");
  if (bookingId) revalidatePath(`/admin/bookings/${bookingId}`);
}

async function rpc(name: string, args: Record<string, unknown>) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw new Error(error.message);
  return data;
}

// ---------------------------------------------------------------- approval

export async function approveBooking(bookingId: string, unitId?: string | null, note = ""): Promise<ActionResult<{ unit_id: string; hold_expires_at: string }>> {
  return runAction(async () => {
    await assertRole("admin");
    const data = await rpc("approve_booking", { p_booking_id: uuid.parse(bookingId), p_unit_id: unitId || null, p_note: note });
    refresh(bookingId);
    return data as { unit_id: string; hold_expires_at: string };
  }, "Approved — vehicle held while we wait for the advance.");
}

export async function confirmBooking(bookingId: string, note = "", overridePayment = false): Promise<ActionResult<null>> {
  return runAction(async () => {
    await assertRole("admin");
    await rpc("confirm_booking", { p_booking_id: uuid.parse(bookingId), p_note: note, p_override_payment: overridePayment });
    refresh(bookingId);
    return null;
  }, "Booking confirmed.");
}

export async function cancelBooking(bookingId: string, status: "cancelled" | "rejected" | "no_show", why: string): Promise<ActionResult<null>> {
  return runAction(async () => {
    await assertRole("admin");
    await rpc("cancel_booking", { p_booking_id: uuid.parse(bookingId), p_status: status, p_reason: reason.parse(why) });
    refresh(bookingId);
    return null;
  }, status === "rejected" ? "Request rejected." : status === "no_show" ? "Marked as no-show." : "Booking cancelled.");
}

export async function markBookingStatus(bookingId: string, to: "pending_confirmation" | "quotation_sent", note = ""): Promise<ActionResult<null>> {
  return runAction(async () => {
    await assertRole("admin");
    await rpc("mark_booking_status", { p_booking_id: uuid.parse(bookingId), p_to: to, p_note: note });
    refresh(bookingId);
    return null;
  }, "Status updated.");
}

const alternativeSchema = z.object({
  vehicleId: z.uuid().optional().nullable(),
  pickupDate: z.string().optional().nullable(),
  pickupTime: z.string().optional().nullable(),
  returnDate: z.string().optional().nullable(),
  returnTime: z.string().optional().nullable(),
  message: z.string().trim().min(3, "Add a short message for the customer").max(1000),
});

export async function proposeAlternative(bookingId: string, raw: unknown): Promise<ActionResult<null>> {
  return runAction(async () => {
    await assertRole("admin");
    const input = alternativeSchema.parse(raw);
    const supabase = await createClient();
    let vehicleName: string | null = null;
    if (input.vehicleId) {
      const { data } = await supabase.from("vehicles").select("name").eq("id", input.vehicleId).single();
      vehicleName = data?.name ?? null;
    }
    await rpc("propose_alternative", {
      p_booking_id: uuid.parse(bookingId),
      p_proposal: {
        vehicle_id: input.vehicleId ?? null,
        vehicle_name: vehicleName,
        pickup: input.pickupDate && input.pickupTime ? `${input.pickupDate} ${input.pickupTime}` : null,
        return: input.returnDate && input.returnTime ? `${input.returnDate} ${input.returnTime}` : null,
        message: input.message,
      },
      p_note: input.message,
    });
    refresh(bookingId);
    return null;
  }, "Alternative recorded. Send it to the customer on WhatsApp.");
}

export async function releaseHold(bookingId: string, note = ""): Promise<ActionResult<null>> {
  return runAction(async () => {
    await assertRole("admin");
    await rpc("release_booking_hold", { p_booking_id: uuid.parse(bookingId), p_note: note });
    refresh(bookingId);
    return null;
  }, "Hold released.");
}

export async function extendHold(bookingId: string, hours: number): Promise<ActionResult<string>> {
  return runAction(async () => {
    await assertRole("admin");
    const data = await rpc("extend_booking_hold", { p_booking_id: uuid.parse(bookingId), p_hours: z.number().int().min(1).max(168).parse(hours) });
    refresh(bookingId);
    return data as string;
  }, "Hold extended.");
}

// ---------------------------------------------------------------- quotation changes

/** Manual +/- adjustment to an unconfirmed booking's quotation (reason required, audited). */
export async function adjustQuote(bookingId: string, amount: number, why: string): Promise<ActionResult<{ previous_total: number; new_total: number }>> {
  return runAction(async () => {
    await assertRole("admin");
    const r = reason.parse(why);
    const adj = z.number().finite().parse(amount);
    const supabase = await createClient();
    const { data: b } = await supabase.from("bookings").select("*").eq("id", uuid.parse(bookingId)).single<Booking>();
    if (!b) throw new Error("Booking not found.");
    const { data: items } = await supabase.from("booking_items").select("*").eq("booking_id", bookingId).order("sort_order");
    const settings = await getSettings();
    const kept = ((items ?? []) as BookingItem[]).filter((i) => i.kind !== "adjustment");
    const adjustment = Math.round((Number(b.adjustment_amount) + adj) * 100) / 100;
    const total = Math.max(0, Number(b.rental_amount) - Number(b.discount_amount) + Number(b.delivery_amount) + Number(b.extras_amount) + adjustment);
    const advance = total > 0 ? Math.min(Math.max(Number(settings.advance_min_amount), Math.round((total * Number(settings.advance_percent)) / 100)), total) : 0;
    const quote = {
      chargeable_days: Number(b.chargeable_days),
      rental_amount: Number(b.rental_amount),
      delivery_amount: Number(b.delivery_amount),
      extras_amount: Number(b.extras_amount),
      discount_amount: Number(b.discount_amount),
      adjustment_amount: adjustment,
      total_amount: total,
      deposit_amount: Number(b.deposit_amount),
      advance_required: advance,
      valid_until: new Date(Date.now() + settings.quotation_validity_hours * 3_600_000).toISOString(),
      items: [
        ...kept.map((i) => ({ kind: i.kind, label: i.label, date: i.service_date, category: i.category, quantity: Number(i.quantity), unit_amount: Number(i.unit_amount), amount: Number(i.amount) })),
        ...(adjustment !== 0 ? [{ kind: "adjustment", label: `Adjustment · ${r}`, quantity: 1, unit_amount: adjustment, amount: adjustment }] : []),
      ],
      adjustment_reason: r,
    };
    const data = await rpc("set_booking_quote", { p_booking_id: bookingId, p_quote: quote, p_reason: r, p_fields: {} });
    refresh(bookingId);
    return data as { previous_total: number; new_total: number };
  }, "Quotation updated.");
}

const requoteSchema = quoteInputSchema.extend({ reason, riders: z.number().int().min(1).max(3).optional(), specialInstructions: z.string().max(1000).optional() });

/** Edit a pending request (dates, vehicle, delivery, extras) and re-price it with the live engine. */
export async function requoteBooking(bookingId: string, raw: unknown): Promise<ActionResult<{ previous_total: number; new_total: number }>> {
  return runAction(async () => {
    await assertRole("admin");
    const input = requoteSchema.parse(raw);
    const priced = await priceRequest(input, { includeUnpublished: true, skipLeadTime: true, excludeBookingId: bookingId });
    if (!priced.ok) throw new Error(priced.error);
    const data = await rpc("set_booking_quote", {
      p_booking_id: uuid.parse(bookingId),
      p_quote: quoteToRpc(priced.quote),
      p_reason: input.reason,
      p_fields: {
        vehicle_id: input.vehicleId,
        pickup_at: priced.pickupAt.toISOString(),
        return_at: priced.returnAt.toISOString(),
        pickup_mode: input.pickupMode,
        return_mode: input.returnMode,
        pickup_zone_id: input.pickupMode === "delivery" ? input.pickupZoneId ?? "" : "",
        return_zone_id: input.returnMode === "delivery" ? input.returnZoneId ?? "" : "",
        extras: input.extras.filter((e) => e.quantity > 0).map((e) => ({ extra_id: e.extraId, quantity: e.quantity })),
        coupon_code: priced.quote.coupon_applied ?? "",
        ...(input.riders ? { riders: input.riders } : {}),
        ...(input.specialInstructions !== undefined ? { special_instructions: input.specialInstructions } : {}),
      },
    });
    refresh(bookingId);
    return data as { previous_total: number; new_total: number };
  }, "Booking updated and re-quoted.");
}

const manualSchema = quoteInputSchema.extend({
  fullName: z.string().trim().min(2),
  phone: z.string().trim().min(10),
  email: z.union([z.email(), z.literal("")]).optional().default(""),
  riders: z.number().int().min(1).max(3).default(1),
  specialInstructions: z.string().max(1000).default(""),
  source: z.enum(["admin", "phone", "whatsapp", "walk_in"]).default("phone"),
  hotelName: z.string().max(120).default(""),
  address: z.string().max(400).default(""),
  mapsLink: z.string().max(500).default(""),
  contactPhone: z.string().max(20).default(""),
  deliveryInstructions: z.string().max(500).default(""),
  slot: z.string().max(40).default(""),
  adjustment: z.number().finite().default(0),
  adjustmentReason: z.string().max(200).default(""),
  approveNow: z.boolean().default(false),
  unitId: z.union([z.uuid(), z.literal("")]).optional(),
});

/** Admin-created booking (phone / WhatsApp / walk-in), priced by the same engine. */
export async function createManualBooking(raw: unknown): Promise<ActionResult<{ id: string; reference: string }>> {
  return runAction(async () => {
    const user = await assertRole("admin");
    const input = manualSchema.parse(raw);
    const phone = normalizePhone(input.phone);
    if (!phone) throw new Error("Enter a valid mobile number.");
    if (input.adjustment !== 0 && input.adjustmentReason.trim().length < 3) throw new Error("Give a reason for the price adjustment.");
    const priced = await priceRequest(input, { includeUnpublished: true, skipLeadTime: true });
    if (!priced.ok) throw new Error(priced.error);
    const q = quoteToRpc(priced.quote);
    if (input.adjustment !== 0) {
      const settings = priced.settings;
      q.adjustment_amount = input.adjustment;
      q.total_amount = Math.max(0, q.total_amount + input.adjustment);
      q.advance_required = q.total_amount > 0 ? Math.min(Math.max(Number(settings.advance_min_amount), Math.round((q.total_amount * Number(settings.advance_percent)) / 100)), q.total_amount) : 0;
      q.items = [...q.items, { kind: "adjustment", label: `Adjustment · ${input.adjustmentReason}`, quantity: 1, unit_amount: input.adjustment, amount: input.adjustment }];
    }
    const details = input.hotelName || input.address
      ? { hotel_name: input.hotelName, address: input.address, maps_link: input.mapsLink, contact_phone: input.contactPhone || phone, instructions: input.deliveryInstructions, slot: input.slot }
      : null;
    const data = (await rpc("create_booking_request", {
      p: {
        source: input.source,
        status: "pending_confirmation",
        vehicle_id: input.vehicleId,
        pickup_at: priced.pickupAt.toISOString(),
        return_at: priced.returnAt.toISOString(),
        pickup_mode: input.pickupMode,
        return_mode: input.returnMode,
        pickup_zone_id: input.pickupMode === "delivery" ? input.pickupZoneId : null,
        return_zone_id: input.returnMode === "delivery" ? input.returnZoneId : null,
        delivery_details: input.pickupMode === "delivery" ? details : null,
        collection_details: input.returnMode === "delivery" ? details : null,
        riders: input.riders,
        special_instructions: input.specialInstructions,
        extras: input.extras.filter((e) => e.quantity > 0).map((e) => ({ extra_id: e.extraId, quantity: e.quantity })),
        coupon_code: priced.quote.coupon_applied,
        customer: { full_name: input.fullName, phone, email: input.email || null },
        quote: q,
        created_by: user.id,
      },
    })) as { id: string; reference: string };
    if (input.approveNow) {
      await rpc("approve_booking", { p_booking_id: data.id, p_unit_id: input.unitId || null, p_note: "Approved at creation" });
    }
    refresh(data.id);
    return data;
  }, "Booking created.");
}

/** Extend a rental: prices the extra period with the live engine and moves the reservation atomically. */
export async function extendBooking(bookingId: string, newReturnDate: string, newReturnTime: string, note = ""): Promise<ActionResult<{ added: number }>> {
  return runAction(async () => {
    await assertRole("admin");
    const supabase = await createClient();
    const { data: b } = await supabase.from("bookings").select("*").eq("id", uuid.parse(bookingId)).single<Booking>();
    if (!b) throw new Error("Booking not found.");
    const settings = await getSettings();
    const newReturn = zonedDateTime(newReturnDate, newReturnTime, settings.timezone);
    const currentReturn = new Date(b.return_at);
    const loaded = await loadQuoteContext(b.vehicle_id, localDateKey(currentReturn), newReturnDate, null, { includeUnpublished: true });
    if (!loaded) throw new Error("Vehicle not found.");
    const quote = computeExtensionQuote(loaded.ctx, currentReturn, newReturn);
    if (!quote.ok) throw new Error(quote.message);
    await rpc("extend_booking", {
      p_booking_id: bookingId,
      p_new_return_at: newReturn.toISOString(),
      p_quote: { total_amount: quote.total_amount, chargeable_days: quote.chargeable_days, items: quote.items.filter((i) => i.amount !== 0), days: quote.days },
      p_note: note,
    });
    refresh(bookingId);
    return { added: quote.total_amount };
  }, "Rental extended.");
}

// ---------------------------------------------------------------- payments & deposits

const paymentSchema = z.object({
  bookingId: z.uuid(),
  kind: z.enum(["advance", "balance", "full", "extra_charge"]),
  amount: z.number().positive("Enter the amount"),
  method: z.enum(["cash", "upi", "bank_transfer", "card", "other"]),
  transactionRef: z.string().trim().max(80).default(""),
  paidAt: z.string().optional(),
  receiptPath: z.string().max(300).optional().default(""),
  notes: z.string().max(500).default(""),
  verify: z.boolean().default(false),
});

/** Records a payment. UPI needs a UTR; it stays "pending" until verified by an authorised user. */
export async function recordPayment(raw: unknown): Promise<ActionResult<string>> {
  return runAction(async () => {
    await assertPermission("payments.record");
    const input = paymentSchema.parse(raw);
    const id = await rpc("record_payment", {
      p: {
        booking_id: input.bookingId,
        kind: input.kind,
        amount: input.amount,
        method: input.method,
        transaction_ref: input.transactionRef,
        receipt_path: input.receiptPath,
        paid_at: input.paidAt || null,
        notes: input.notes,
        verify: input.verify,
      },
    });
    refresh(input.bookingId);
    return id as string;
  }, "Payment recorded.");
}

export async function verifyPayment(paymentId: string, approve: boolean, why = ""): Promise<ActionResult<null>> {
  return runAction(async () => {
    await assertPermission("payments.verify");
    await rpc("verify_payment", { p_payment_id: uuid.parse(paymentId), p_approve: approve, p_reason: why });
    refresh();
    return null;
  }, approve ? "Payment verified." : "Payment rejected.");
}

const depositSchema = z.object({
  amount: z.number().min(0),
  method: z.enum(["cash", "upi", "bank_transfer", "card", "other"]).optional(),
  transactionRef: z.string().max(80).default(""),
  reason: z.string().max(300).default(""),
  notes: z.string().max(500).optional(),
});

export async function recordDeposit(bookingId: string, action: "collect" | "deduct" | "refund", raw: unknown): Promise<ActionResult<null>> {
  return runAction(async () => {
    await assertPermission(action === "refund" ? "payments.verify" : "payments.record");
    const input = depositSchema.parse(raw);
    await rpc("record_deposit", {
      p_booking_id: uuid.parse(bookingId),
      p_action: action,
      p: { amount: input.amount, method: input.method ?? null, transaction_ref: input.transactionRef, reason: input.reason, notes: input.notes },
    });
    refresh(bookingId);
    return null;
  }, action === "collect" ? "Deposit collected." : action === "refund" ? "Deposit refund recorded." : "Deduction recorded.");
}

const refundSchema = z.object({
  amount: z.number().positive(),
  method: z.enum(["cash", "upi", "bank_transfer", "card", "other"]),
  reference: z.string().max(80).default(""),
  reason,
  processed: z.boolean().default(false),
});

/** Refund of rental payments (e.g. after cancellation). Deposits use recordDeposit. */
export async function createRefund(bookingId: string, raw: unknown): Promise<ActionResult<null>> {
  return runAction(async () => {
    const user = await assertPermission("payments.verify");
    const input = refundSchema.parse(raw);
    const supabase = await createClient();
    check(
      await supabase.from("refunds").insert({
        booking_id: uuid.parse(bookingId),
        amount: input.amount,
        method: input.method,
        reference: input.reference || null,
        reason: input.reason,
        status: input.processed ? "processed" : "pending",
        processed_by: input.processed ? user.id : null,
        processed_at: input.processed ? new Date().toISOString() : null,
        created_by: user.id,
      }),
    );
    refresh(bookingId);
    return null;
  }, "Refund recorded.");
}

export async function markRefundProcessed(refundId: string, reference = ""): Promise<ActionResult<null>> {
  return runAction(async () => {
    const user = await assertPermission("payments.verify");
    const supabase = await createClient();
    check(
      await supabase.from("refunds").update({ status: "processed", reference: reference || null, processed_by: user.id, processed_at: new Date().toISOString() }).eq("id", uuid.parse(refundId)),
    );
    refresh();
    return null;
  }, "Refund marked as processed.");
}

// ---------------------------------------------------------------- handover & return

const handoverSchema = z.object({
  idVerified: z.literal(true, { error: "Verify the customer's ID" }),
  licenceVerified: z.literal(true, { error: "Verify the driving licence" }),
  agreementAccepted: z.literal(true, { error: "The rental agreement must be accepted" }),
  idDocumentType: z.string().max(40).default(""),
  licenceNumber: z.string().max(40).default(""),
  photos: z.array(z.string().max(300)).max(12).default([]),
  existingDamage: z.string().max(1000).default(""),
  fuelLevel: z.enum(["empty", "quarter", "half", "three_quarter", "full"]),
  odometerKm: z.number().int().min(0),
  helmetsCount: z.number().int().min(0).max(3),
  notes: z.string().max(1000).default(""),
});

export async function startRental(bookingId: string, raw: unknown): Promise<ActionResult<null>> {
  return runAction(async () => {
    await assertRole("staff");
    const h = handoverSchema.parse(raw);
    await rpc("start_rental", {
      p_booking_id: uuid.parse(bookingId),
      p: {
        id_verified: h.idVerified, licence_verified: h.licenceVerified, agreement_accepted: h.agreementAccepted,
        id_document_type: h.idDocumentType, licence_number: h.licenceNumber, photos: h.photos, existing_damage: h.existingDamage,
        fuel_level: h.fuelLevel, odometer_km: h.odometerKm, helmets_count: h.helmetsCount, notes: h.notes,
      },
    });
    refresh(bookingId);
    return null;
  }, "Handover recorded — rental is now active.");
}

const returnSchema = z.object({
  returnedAt: z.string().optional(),
  photos: z.array(z.string().max(300)).max(12).default([]),
  fuelLevel: z.enum(["empty", "quarter", "half", "three_quarter", "full"]),
  odometerKm: z.number().int().min(0),
  newDamage: z.string().max(1000).default(""),
  damageCharge: z.number().min(0).default(0),
  extraCharges: z.number().min(0).default(0),
  extraChargesNote: z.string().max(300).default(""),
  helmetsReturned: z.number().int().min(0).max(3),
  checklist: z.record(z.string(), z.boolean()).default({}),
  depositDeduction: z.number().min(0).default(0),
  waiveLateFee: z.boolean().default(false),
  needsMaintenance: z.boolean().default(false),
  notes: z.string().max(1000).default(""),
});

export async function completeReturn(bookingId: string, raw: unknown): Promise<ActionResult<{ late_minutes: number; late_fee: number; added: number }>> {
  return runAction(async () => {
    await assertRole("staff");
    const r = returnSchema.parse(raw);
    const data = await rpc("complete_return", {
      p_booking_id: uuid.parse(bookingId),
      p: {
        returned_at: r.returnedAt || null, photos: r.photos, fuel_level: r.fuelLevel, odometer_km: r.odometerKm,
        new_damage: r.newDamage, damage_charge: r.damageCharge, extra_charges: r.extraCharges,
        extra_charges_note: r.extraChargesNote || r.newDamage, helmets_returned: r.helmetsReturned, checklist: r.checklist,
        deposit_deduction: r.depositDeduction, waive_late_fee: r.waiveLateFee, needs_maintenance: r.needsMaintenance, notes: r.notes,
      },
    });
    refresh(bookingId);
    return data as { late_minutes: number; late_fee: number; added: number };
  }, "Return inspection completed.");
}

export async function completeBooking(bookingId: string, note = "", force = false): Promise<ActionResult<null>> {
  return runAction(async () => {
    await assertRole("admin");
    await rpc("complete_booking", { p_booking_id: uuid.parse(bookingId), p_note: note, p_force: force });
    refresh(bookingId);
    return null;
  }, "Booking completed.");
}

// ---------------------------------------------------------------- assignment, notes, communication

export async function assignStaff(bookingId: string, staffId: string | null): Promise<ActionResult<null>> {
  return runAction(async () => {
    await assertRole("admin");
    const supabase = await createClient();
    check(await supabase.from("bookings").update({ assigned_staff_id: staffId || null }).eq("id", uuid.parse(bookingId)));
    refresh(bookingId);
    return null;
  }, "Staff assigned.");
}

export async function addBookingNote(bookingId: string, body: string): Promise<ActionResult<null>> {
  return runAction(async () => {
    const user = await assertRole("staff");
    const supabase = await createClient();
    check(await supabase.from("booking_notes").insert({ booking_id: uuid.parse(bookingId), body: z.string().trim().min(1).max(2000).parse(body), author_id: user.id }));
    refresh(bookingId);
    return null;
  }, "Note added.");
}

/** Records that staff opened a WhatsApp click-to-chat link (NOT proof that it was sent). */
export async function logWhatsAppOpened(bookingId: string, templateKey: string, message: string): Promise<ActionResult<null>> {
  return runAction(async () => {
    const user = await assertRole("staff");
    const supabase = await createClient();
    const { data: b } = await supabase.from("bookings").select("customer_id").eq("id", bookingId).single();
    check(
      await supabase.from("communication_logs").insert({
        booking_id: bookingId, customer_id: b?.customer_id ?? null, channel: "whatsapp", action: "link_opened",
        template_key: templateKey, message: message.slice(0, 4000), created_by: user.id,
      }),
    );
    refresh(bookingId);
    return null;
  });
}

/** Sends through the WhatsApp Business Cloud API when configured. Logs api_sent only on success. */
export async function sendWhatsAppViaApi(bookingId: string, templateKey: string, message: string): Promise<ActionResult<null>> {
  return runAction(async () => {
    const user = await assertRole("staff");
    if (!cloudApiEnabled()) throw new Error("WhatsApp Cloud API is not configured. Use the click-to-chat button.");
    const supabase = await createClient();
    const { data: b } = await supabase.from("bookings").select("customer_id, customer_snapshot").eq("id", bookingId).single();
    const to = (b?.customer_snapshot as { phone?: string } | null)?.phone;
    if (!to) throw new Error("Customer phone number missing.");
    const res = await sendWhatsAppText(to, message);
    await supabase.from("communication_logs").insert({
      booking_id: bookingId, customer_id: b?.customer_id ?? null, channel: "whatsapp", action: res.sent ? "api_sent" : "api_failed",
      template_key: templateKey, message: res.sent ? message.slice(0, 4000) : `${res.error}\n---\n${message}`.slice(0, 4000), created_by: user.id,
    });
    refresh(bookingId);
    if (!res.sent) throw new Error(`WhatsApp API did not accept the message: ${res.error}`);
    return null;
  }, "Message sent via WhatsApp Business API.");
}

export async function logCall(bookingId: string, summary: string): Promise<ActionResult<null>> {
  return runAction(async () => {
    const user = await assertRole("staff");
    const supabase = await createClient();
    const { data: b } = await supabase.from("bookings").select("customer_id").eq("id", bookingId).single();
    check(await supabase.from("communication_logs").insert({ booking_id: bookingId, customer_id: b?.customer_id ?? null, channel: "phone", action: "call_logged", message: z.string().trim().min(2).max(2000).parse(summary), created_by: user.id }));
    refresh(bookingId);
    return null;
  }, "Call logged.");
}

const taskSchema = z.object({
  assignedTo: z.union([z.uuid(), z.literal(""), z.null()]).optional(),
  status: z.enum(["not_assigned", "assigned", "out_for_delivery", "delivered", "collection_scheduled", "collected", "completed"]).optional(),
  slot: z.string().max(40).optional(),
  notes: z.string().max(1000).optional(),
});

export async function updateDeliveryTask(taskId: string, raw: unknown): Promise<ActionResult<null>> {
  return runAction(async () => {
    await assertRole("staff");
    const input = taskSchema.parse(raw);
    const patch: Record<string, unknown> = {};
    if (input.assignedTo !== undefined) {
      patch.assigned_to = input.assignedTo || null;
      if (input.status === undefined) patch.status = input.assignedTo ? "assigned" : "not_assigned";
    }
    if (input.status) patch.status = input.status;
    if (input.slot !== undefined) patch.slot = input.slot;
    if (input.notes !== undefined) patch.notes = input.notes;
    if (input.status && ["delivered", "collected", "completed"].includes(input.status)) patch.completed_at = new Date().toISOString();
    const supabase = await createClient();
    const { data, error } = await supabase.from("delivery_tasks").update(patch).eq("id", uuid.parse(taskId)).select("booking_id").maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) throw new Error("You can only update deliveries assigned to you.");
    refresh(data.booking_id as string);
    return null;
  }, "Delivery updated.");
}

// ---------------------------------------------------------------- private files

const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp", "image/heic", "application/pdf"];

/** Uploads to the private bucket and returns its storage path (never a public URL). */
export async function uploadPrivateFile(formData: FormData): Promise<ActionResult<{ path: string }>> {
  return runAction(async () => {
    await assertRole("staff");
    const file = formData.get("file");
    const folder = String(formData.get("folder") ?? "misc").replace(/[^a-z0-9/_-]/gi, "").slice(0, 80) || "misc";
    if (!(file instanceof File)) throw new Error("Choose a file to upload.");
    if (file.size > 10 * 1024 * 1024) throw new Error("Files must be under 10 MB.");
    if (!ALLOWED_TYPES.includes(file.type)) throw new Error("Upload a JPG, PNG, WebP, HEIC or PDF file.");
    const ext = file.name.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "") || "bin";
    const path = `${folder}/${crypto.randomUUID()}.${ext}`;
    const supabase = await createClient();
    const { error } = await supabase.storage.from("rental-private").upload(path, file, { contentType: file.type, upsert: false });
    if (error) throw new Error(error.message);
    return { path };
  }, "Uploaded.");
}

export async function getPrivateFileUrl(path: string): Promise<ActionResult<string>> {
  return runAction(async () => {
    await assertRole("staff");
    const supabase = await createClient();
    const { data, error } = await supabase.storage.from("rental-private").createSignedUrl(z.string().min(3).max(300).parse(path), 300);
    if (error) throw new Error(error.message);
    return data.signedUrl;
  });
}
