import type { Metadata } from "next";
import Link from "next/link";
import { getSiteSettings } from "@/features/site/queries";
import { PageIntro } from "@/features/explore/editorial";
import { BookingTracker } from "@/features/tracking/booking-tracker";
import { DEMO_PASS_BOOKING, isDemoMode } from "@/lib/demo/accounts";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

/** Demo only: the sample confirmed booking, so visitors can open a rental pass. */
async function demoBookingRef(): Promise<string | null> {
  if (!isDemoMode) return null;
  const { data } = await createAdminClient()
    .from("bookings")
    .select("reference")
    .eq("status", "confirmed")
    .eq("customer_snapshot->>phone", `91${DEMO_PASS_BOOKING.phone}`)
    .limit(1)
    .maybeSingle();
  return (data as { reference: string } | null)?.reference ?? null;
}

export const metadata: Metadata = {
  title: "My booking — track your scooter rental",
  description: "Check the status of your Gokarna Ride booking with your reference and mobile number: approval, payment, pickup details and quotation.",
  robots: { index: false, follow: true },
  alternates: { canonical: "/my-booking" },
};

export default async function MyBookingPage({ searchParams }: PageProps<"/my-booking">) {
  const [sp, s, demoRef] = await Promise.all([searchParams, getSiteSettings(), demoBookingRef()]);
  const raw = typeof sp.ref === "string" ? sp.ref : "";
  const initialRef = /^[A-Za-z0-9-]{1,20}$/.test(raw) ? raw.toUpperCase() : "";

  return (
    <>
      <PageIntro
        eyebrow="My booking"
        title="Track your booking"
        lead="Enter your booking reference and the mobile number you booked with to see the status, your quotation and what happens next."
      />
      <div className="container-page pb-24">
        {demoRef && (
          <p className="mb-6 rounded-2xl border border-gold/40 bg-gold/10 px-4 py-3 text-sm">
            <span className="font-semibold">Demo:</span> try reference <span className="font-mono font-semibold">{demoRef}</span> with mobile{" "}
            <span className="font-mono font-semibold">{DEMO_PASS_BOOKING.phone}</span> to see a confirmed booking and its rental pass.
          </p>
        )}
        <BookingTracker
          initialRef={initialRef}
          settings={{
            businessName: s.business_name,
            whatsappNumber: s.whatsapp_number,
            phone: s.phone,
            upiId: s.upi_id,
            upiPayeeName: s.upi_payee_name,
            pickupInstructions: s.pickup_instructions,
            returnInstructions: s.return_instructions,
            cancellationPolicy: s.cancellation_policy,
            balancePolicy: s.balance_policy,
            shopAddress: s.shop_address,
            shopMapUrl: s.shop_map_url,
          }}
        />
        <p className="mt-10 text-sm text-muted-foreground">
          Have an account? <Link href="/account" className="font-semibold text-primary underline-offset-4 hover:underline">See all your bookings</Link>. Lost your reference? Message us on WhatsApp with your name and dates.
        </p>
      </div>
    </>
  );
}
