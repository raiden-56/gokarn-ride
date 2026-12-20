"use server";

// Extra read-only server actions used by the admin operations console.
// All booking mutations live in src/features/admin/booking-actions.ts.

import { z } from "zod";
import { assertPermission, assertRole } from "@/lib/auth";
import { runAction, type ActionResult } from "@/lib/action";
import { createClient } from "@/lib/supabase/server";
import { priceRequest } from "@/features/booking/server";
import { quoteInputSchema } from "@/features/booking/schemas";
import type { Quote } from "@/features/pricing/types";
import type { UnitOption } from "./types";

export interface ManualQuotePreview {
  quote: Quote;
  availableUnits: number;
  units: UnitOption[];
  adjustment: number;
  adjustedTotal: number;
  adjustedAdvance: number;
}

const previewSchema = quoteInputSchema.extend({ adjustment: z.number().finite().default(0) });

/** Live quotation for the manual booking form (admin pricing view: drafts included, lead time skipped). */
export async function previewManualQuote(raw: unknown): Promise<ActionResult<ManualQuotePreview>> {
  return runAction(async () => {
    await assertRole("admin");
    const input = previewSchema.parse(raw);
    const priced = await priceRequest(input, { includeUnpublished: true, skipLeadTime: true });
    if (!priced.ok) throw new Error(priced.error);
    const supabase = await createClient();
    const { data: units } = await supabase.rpc("get_available_units", {
      p_vehicle_id: input.vehicleId,
      p_start: priced.pickupAt.toISOString(),
      p_end: priced.returnAt.toISOString(),
    });
    const s = priced.settings;
    const total = Math.max(0, priced.quote.total_amount + input.adjustment);
    const advance =
      input.adjustment === 0
        ? priced.quote.advance_required
        : total > 0
          ? Math.min(Math.max(Number(s.advance_min_amount), Math.round((total * Number(s.advance_percent)) / 100)), total)
          : 0;
    return {
      quote: priced.quote,
      availableUnits: priced.availableUnits,
      units: ((units ?? []) as UnitOption[]).map((u) => ({ id: u.id, registration_number: u.registration_number, nickname: u.nickname, color: u.color })),
      adjustment: input.adjustment,
      adjustedTotal: total,
      adjustedAdvance: advance,
    };
  });
}

/** Free units of a vehicle for a period (live check against the reservation ledger). */
export async function listAvailableUnits(vehicleId: string, startIso: string, endIso: string, excludeBookingId?: string): Promise<ActionResult<UnitOption[]>> {
  return runAction(async () => {
    await assertRole("admin");
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("get_available_units", {
      p_vehicle_id: z.uuid().parse(vehicleId),
      p_start: z.iso.datetime({ offset: true }).parse(startIso),
      p_end: z.iso.datetime({ offset: true }).parse(endIso),
      p_exclude_booking: excludeBookingId ? z.uuid().parse(excludeBookingId) : null,
    });
    if (error) throw new Error(error.message);
    return ((data ?? []) as UnitOption[]).map((u) => ({ id: u.id, registration_number: u.registration_number, nickname: u.nickname, color: u.color }));
  });
}

export interface BookingLookup {
  id: string;
  reference: string;
  customer_name: string;
  phone: string;
  status: string;
  total_amount: number;
  amount_paid: number;
  advance_required: number;
}

/** Finds bookings by reference / customer name / phone for recording a payment. */
export async function findBookingsForPayment(query: string): Promise<ActionResult<BookingLookup[]>> {
  return runAction(async () => {
    await assertPermission("payments.record");
    const q = z.string().trim().max(60).parse(query).replace(/[%*,()\\:."']/g, " ").trim();
    if (q.length < 2) return [];
    const digits = q.replace(/\D/g, "");
    const supabase = await createClient();
    const filters = [`reference.ilike.*${q}*`, `customer_snapshot->>full_name.ilike.*${q}*`];
    if (digits.length >= 4) filters.push(`customer_snapshot->>phone.ilike.*${digits}*`);
    const { data, error } = await supabase
      .from("bookings")
      .select("id, reference, status, total_amount, amount_paid, advance_required, customer_snapshot")
      .or(filters.join(","))
      .not("status", "in", "(rejected,expired)")
      .order("created_at", { ascending: false })
      .limit(8);
    if (error) throw new Error(error.message);
    return (data ?? []).map((b) => ({
      id: b.id as string,
      reference: b.reference as string,
      customer_name: (b.customer_snapshot as { full_name?: string })?.full_name ?? "",
      phone: (b.customer_snapshot as { phone?: string })?.phone ?? "",
      status: b.status as string,
      total_amount: Number(b.total_amount),
      amount_paid: Number(b.amount_paid),
      advance_required: Number(b.advance_required),
    }));
  });
}
