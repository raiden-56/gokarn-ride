import "server-only";
import { z } from "zod";
import { computeQuote } from "@/features/pricing/engine";
import { countAvailableUnits, getSettings, loadQuoteContext } from "@/features/pricing/context";
import type { Quote } from "@/features/pricing/types";
import { zonedDateTime } from "@/lib/time";
import type { BusinessSettings, Vehicle } from "@/types/db";
import { quoteInputSchema } from "./schemas";

export type ParsedQuoteInput = z.output<typeof quoteInputSchema>;

export type PricedRequest =
  | { ok: true; quote: Quote; availableUnits: number; vehicle: Vehicle; settings: BusinessSettings; pickupAt: Date; returnAt: Date }
  | { ok: false; error: string; code?: string };

/** Server-side quotation + availability for one request. */
export async function priceRequest(
  input: ParsedQuoteInput,
  opts: { includeUnpublished?: boolean; skipLeadTime?: boolean; excludeBookingId?: string } = {},
): Promise<PricedRequest> {
  const settings = await getSettings();
  const pickupAt = zonedDateTime(input.pickupDate, input.pickupTime, settings.timezone);
  const returnAt = zonedDateTime(input.returnDate, input.returnTime, settings.timezone);
  const loaded = await loadQuoteContext(input.vehicleId, input.pickupDate, input.returnDate, input.couponCode, {
    includeUnpublished: opts.includeUnpublished,
  });
  if (!loaded) return { ok: false, error: "This vehicle is not available for booking.", code: "VEHICLE_NOT_FOUND" };

  const result = computeQuote(loaded.ctx, {
    pickupAt,
    returnAt,
    pickupMode: input.pickupMode,
    returnMode: input.returnMode,
    pickupZoneId: input.pickupZoneId,
    returnZoneId: input.returnZoneId,
    extras: input.extras,
    couponCode: input.couponCode || null,
    skipLeadTime: opts.skipLeadTime,
  });
  if (!result.ok) return { ok: false, error: result.message, code: result.code };

  const availableUnits = await countAvailableUnits(input.vehicleId, pickupAt, returnAt, opts.excludeBookingId);
  return { ok: true, quote: result, availableUnits, vehicle: loaded.vehicle, settings, pickupAt, returnAt };
}

/** Shape stored in bookings / booking_items via the create_booking_request RPC. */
export function quoteToRpc(quote: Quote) {
  return {
    chargeable_days: quote.chargeable_days,
    rental_amount: quote.rental_amount,
    delivery_amount: quote.delivery_amount,
    extras_amount: quote.extras_amount,
    discount_amount: quote.discount_amount,
    adjustment_amount: quote.adjustment_amount,
    total_amount: quote.total_amount,
    deposit_amount: quote.deposit_amount,
    advance_required: quote.advance_required,
    valid_until: quote.valid_until,
    items: quote.items,
    days: quote.days,
    notes: quote.notes,
    billing_mode: quote.billing_mode,
    coupon_applied: quote.coupon_applied,
    computed_at: quote.computed_at,
    pickup_at: quote.pickup_at,
    return_at: quote.return_at,
    vehicle_id: quote.vehicle_id,
    vehicle_name: quote.vehicle_name,
  };
}
