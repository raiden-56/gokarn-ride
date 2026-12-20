"use server";

import { z } from "zod";
import { runAction, type ActionResult } from "@/lib/action";
import { getSessionUser } from "@/lib/auth";
import { escapeHtml, sendEmail } from "@/lib/email";
import { formatDateTime, formatINR, normalizePhone } from "@/lib/format";
import { rateLimit } from "@/lib/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";
import { siteUrl } from "@/lib/env";
import type { Quote } from "@/features/pricing/types";
import { bookingTemplateVars, renderTemplate, whatsappLink } from "@/features/whatsapp/templates";
import { bookingRequestSchema, enquirySchema, lookupSchema, quoteInputSchema, reviewSubmissionSchema } from "./schemas";
import { priceRequest, quoteToRpc } from "./server";

export interface QuoteResponse {
  quote: Quote;
  available: boolean;
  availableUnits: number;
}

/** Live quotation for the booking widget. Prices come only from the database. */
export async function getQuote(raw: unknown): Promise<ActionResult<QuoteResponse>> {
  return runAction(async () => {
    const limit = await rateLimit("quote", 60, 60_000);
    if (!limit.ok) throw new Error(`Too many requests — please wait ${limit.retryAfter}s.`);
    const input = quoteInputSchema.parse(raw);
    const priced = await priceRequest(input);
    if (!priced.ok) throw new Error(priced.error);
    return { quote: priced.quote, available: priced.availableUnits > 0, availableUnits: priced.availableUnits };
  });
}

export interface SubmittedBooking {
  reference: string;
  whatsappUrl: string;
}

/** Creates a booking request (status: new request, pending admin approval). */
export async function submitBookingRequest(raw: unknown): Promise<ActionResult<SubmittedBooking>> {
  return runAction(async () => {
    const limit = await rateLimit("booking", 6, 10 * 60_000);
    if (!limit.ok) throw new Error(`Too many booking requests from this device — please wait ${Math.ceil(limit.retryAfter / 60)} min or message us on WhatsApp.`);
    const input = bookingRequestSchema.parse(raw);
    if (input.website) throw new Error("Unable to submit this request.");
    const phone = normalizePhone(input.phone);
    if (!phone) throw new z.ZodError([{ code: "custom", path: ["phone"], message: "Enter a valid mobile number", input: input.phone }]);

    // Re-price on the server; any client-side amount is ignored.
    const priced = await priceRequest(input);
    if (!priced.ok) throw new Error(priced.error);
    if (priced.availableUnits < 1) {
      throw new Error("Sorry — this vehicle is fully booked for those dates. Try different dates or another vehicle.");
    }
    const { quote, vehicle, settings } = priced;

    const user = await getSessionUser();
    const toDetails = (d: NonNullable<typeof input.delivery>) => ({
      hotel_name: d.hotelName,
      address: d.address,
      maps_link: d.mapsLink,
      contact_phone: d.contactPhone,
      instructions: d.instructions,
      slot: d.slot,
    });
    const delivery = input.pickupMode === "delivery" && input.delivery ? toDetails(input.delivery) : null;
    const collection =
      input.returnMode === "delivery"
        ? input.collectionSameAsDelivery
          ? delivery ?? (input.delivery ? toDetails(input.delivery) : null)
          : input.collection
            ? toDetails(input.collection)
            : null
        : null;

    const { data, error } = await createAdminClient().rpc("create_booking_request", {
      p: {
        source: "web",
        vehicle_id: vehicle.id,
        pickup_at: priced.pickupAt.toISOString(),
        return_at: priced.returnAt.toISOString(),
        pickup_mode: input.pickupMode,
        return_mode: input.returnMode,
        pickup_zone_id: input.pickupMode === "delivery" ? input.pickupZoneId : null,
        return_zone_id: input.returnMode === "delivery" ? input.returnZoneId : null,
        delivery_details: delivery,
        collection_details: collection,
        riders: input.riders,
        special_instructions: input.specialInstructions,
        extras: input.extras.filter((e) => e.quantity > 0).map((e) => ({ extra_id: e.extraId, quantity: e.quantity })),
        coupon_code: quote.coupon_applied,
        customer: {
          full_name: input.fullName,
          phone,
          email: input.email || null,
          profile_id: user?.profile.role === "customer" ? user.id : null,
        },
        quote: quoteToRpc(quote),
      },
    });
    if (error) throw new Error(error.message);
    const reference = (data as { reference: string }).reference;

    const { data: tpl } = await createAdminClient()
      .from("whatsapp_templates").select("body,is_active").eq("key", "request_received").maybeSingle();
    const vars = bookingTemplateVars(
      {
        reference,
        customer_name: input.fullName,
        vehicle_name: vehicle.name,
        pickup_at: quote.pickup_at,
        return_at: quote.return_at,
        pickup_mode: input.pickupMode,
        total_amount: quote.total_amount,
        advance_required: quote.advance_required,
        deposit_amount: quote.deposit_amount,
        amount_paid: 0,
        delivery_address: delivery?.address,
      },
      settings,
      siteUrl,
    );
    const text = tpl?.is_active
      ? renderTemplate(tpl.body, vars)
      : `Hi ${settings.business_name}, I submitted booking request ${reference} for the ${vehicle.name} (${vars.pickup} → ${vars.return}). Quoted: ${vars.total}.`;

    // Best-effort email notifications (skipped when email is not configured)
    const summary = `<p><b>${escapeHtml(reference)}</b> · ${escapeHtml(vehicle.name)}</p><p>${escapeHtml(vars.pickup)} → ${escapeHtml(vars.return)}</p><p>Quoted: ${escapeHtml(formatINR(quote.total_amount))} + deposit ${escapeHtml(formatINR(quote.deposit_amount))}</p>`;
    if (settings.email) {
      void sendEmail(settings.email, `New booking request ${reference}`, `<p>${escapeHtml(input.fullName)} (${escapeHtml(input.phone)}) requested a vehicle.</p>${summary}`);
    }
    if (input.email) {
      void sendEmail(
        input.email,
        `We received your booking request ${reference}`,
        `<p>Hi ${escapeHtml(input.fullName)}, thank you! Your request is <b>pending approval</b> — we will confirm availability shortly.</p>${summary}<p>Track it any time: <a href="${siteUrl}/my-booking?ref=${reference}">${siteUrl}/my-booking</a></p>`,
      );
    }

    return { reference, whatsappUrl: whatsappLink(settings.whatsapp_number, text) };
  });
}

export interface LookupResult {
  id: string;
  reference: string;
  status: string;
  payment_status: string;
  delivery_status: string;
  pickup_at: string;
  return_at: string;
  pickup_mode: "shop" | "delivery";
  return_mode: "shop" | "delivery";
  delivery_details: Record<string, string> | null;
  riders: number;
  chargeable_days: number;
  rental_amount: number;
  delivery_amount: number;
  extras_amount: number;
  discount_amount: number;
  adjustment_amount: number;
  extra_charges_amount: number;
  total_amount: number;
  deposit_amount: number;
  advance_required: number;
  amount_paid: number;
  amount_refunded: number;
  hold_expires_at: string | null;
  quote_valid_until: string | null;
  alternative_proposal: Record<string, string> | null;
  rejection_reason: string | null;
  cancellation_reason: string | null;
  created_at: string;
  customer_name: string;
  /** Present only for confirmed / in-progress bookings: the rental pass QR token. */
  pass_token: string | null;
  /** Assigned unit (nickname or number plate), shown once confirmed. */
  unit_label: string | null;
  vehicle: { name: string; brand: string; slug: string; image: string | null };
  items: { kind: string; label: string; date: string | null; category: string | null; quantity: number; unit_amount: number; amount: number }[];
  history: { status: string; at: string }[];
}

/** Booking lookup by reference + mobile number. */
export async function lookupBooking(raw: unknown): Promise<ActionResult<LookupResult>> {
  return runAction(async () => {
    const limit = await rateLimit("lookup", 12, 10 * 60_000);
    if (!limit.ok) throw new Error("Too many attempts — please try again in a few minutes.");
    const input = lookupSchema.parse(raw);
    const { data, error } = await createAdminClient().rpc("lookup_booking", { p_reference: input.reference, p_phone: input.phone });
    if (error) throw new Error(error.message);
    if (!data) throw new Error("We couldn't find a booking with that reference and mobile number.");
    return data as LookupResult;
  });
}

/** Contact form, cancellation and extension requests. */
export async function submitEnquiry(raw: unknown): Promise<ActionResult<{ id: string }>> {
  return runAction(async () => {
    const limit = await rateLimit("enquiry", 5, 10 * 60_000);
    if (!limit.ok) throw new Error("Too many messages — please try again later or WhatsApp us.");
    const input = enquirySchema.parse(raw);
    if (input.website) throw new Error("Unable to send this message.");
    const phone = normalizePhone(input.phone);
    if (!phone) throw new Error("Enter a valid mobile number.");
    const db = createAdminClient();
    let bookingId: string | null = null;
    if (input.reference) {
      const { data } = await db.rpc("lookup_booking", { p_reference: input.reference, p_phone: phone });
      if (!data && (input.type === "cancellation" || input.type === "extension")) {
        throw new Error("Booking reference and mobile number don't match.");
      }
      bookingId = (data as { id?: string } | null)?.id ?? null;
    }
    const { data, error } = await db
      .from("enquiries")
      .insert({
        type: input.type,
        name: input.name,
        phone,
        email: input.email || null,
        subject: input.subject || (input.reference ? `${input.type} · ${input.reference}` : ""),
        message: input.message,
        booking_id: bookingId,
      })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    await db.from("notifications").insert({
      type: `enquiry_${input.type}`,
      title: input.type === "cancellation" ? `Cancellation request · ${input.reference}` : `New enquiry from ${input.name}`,
      body: input.message.slice(0, 160),
      booking_id: bookingId,
      min_role: "staff",
    });
    return { id: data.id as string };
  }, "Thanks — we'll get back to you shortly.");
}

/** Customers can review a completed rental; reviews stay unpublished until an admin approves. */
export async function submitReview(raw: unknown): Promise<ActionResult<null>> {
  return runAction(async () => {
    const limit = await rateLimit("review", 3, 60 * 60_000);
    if (!limit.ok) throw new Error("Too many attempts — please try later.");
    const input = reviewSubmissionSchema.parse(raw);
    const db = createAdminClient();
    const { data } = await db.rpc("lookup_booking", { p_reference: input.reference, p_phone: input.phone });
    const booking = data as LookupResult | null;
    if (!booking) throw new Error("Booking reference and mobile number don't match.");
    if (booking.status !== "completed") throw new Error("You can leave a review once your rental is completed.");
    const { data: existing } = await db.from("reviews").select("id").eq("booking_id", booking.id).maybeSingle();
    if (existing) throw new Error("A review for this booking has already been submitted.");
    const { data: b } = await db.from("bookings").select("vehicle_id").eq("id", booking.id).single();
    const { error } = await db.from("reviews").insert({
      customer_name: booking.customer_name,
      location: input.location,
      rating: input.rating,
      title: input.title,
      body: input.body,
      booking_id: booking.id,
      vehicle_id: b?.vehicle_id ?? null,
      source: "website",
      is_verified: true,
      is_published: false,
    });
    if (error) throw new Error(error.message);
    return null;
  }, "Thank you! Your review will appear once it has been approved.");
}

export async function formatBookingWindow(pickup: string, ret: string) {
  return `${formatDateTime(pickup)} → ${formatDateTime(ret)}`;
}
