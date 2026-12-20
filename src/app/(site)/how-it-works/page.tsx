import type { Metadata } from "next";
import Link from "next/link";
import { BadgeCheck, CalendarRange, FileText, Hotel, KeyRound, ShieldCheck, Smartphone, Store, Timer, Wallet } from "lucide-react";
import { getDeliveryZones, getSiteSettings } from "@/features/site/queries";
import { Reveal } from "@/components/site/motion";
import { buttonVariants } from "@/components/ui/button";
import { PageIntro, Paragraphs, RentCta } from "@/features/explore/editorial";
import { formatINR, pluralize } from "@/lib/format";
import { cn } from "@/lib/utils";

export const revalidate = 60;

export const metadata: Metadata = {
  title: "How it works — booking a scooter rental in Gokarna",
  description:
    "Request your scooter online, get approval and a temporary hold, pay a small UPI advance to confirm, then pick up at our Gokarna shop or get it delivered to your hotel. Documents, pricing and payment policy explained.",
  alternates: { canonical: "/how-it-works" },
  openGraph: { title: "How booking works · Gokarna Ride", url: "/how-it-works" },
};

function hoursLabel(h: number) {
  return h % 24 === 0 && h >= 24 ? pluralize(h / 24, "day") : pluralize(h, "hour");
}

export default async function HowItWorksPage() {
  const [s, zones] = await Promise.all([getSiteSettings(), getDeliveryZones()]);
  const grace = s.grace_minutes;
  const partial =
    s.partial_day_mode === "half_day"
      ? `If you go over a full block by more than the grace period but less than ${pluralize(s.half_day_max_hours, "hour")}, the extra time is charged as a half day; longer than that counts as another full day.`
      : s.partial_day_mode === "hourly"
        ? "Extra time beyond a full block (after the grace period) is charged by the hour, up to the cost of a full day."
        : "Any extra time beyond a full block (after the grace period) counts as another day.";

  const steps = [
    {
      icon: CalendarRange,
      title: "Choose your scooter and dates",
      body: `Pick a vehicle, your pickup and return times, and whether you'll collect from our shop or want it delivered. You'll see an itemised, day-by-day quote straight away — nothing is hidden.${s.min_rental_hours ? ` The minimum rental is ${hoursLabel(s.min_rental_hours)}.` : ""}`,
    },
    {
      icon: Smartphone,
      title: "Send your booking request",
      body: "Add your name and mobile number and submit. You get a booking reference instantly — use it to track your request on “My Booking” or share it with us on WhatsApp. Submitting a request does not yet reserve a vehicle.",
    },
    {
      icon: BadgeCheck,
      title: "We approve and hold your scooter",
      body: `Our team checks availability and approves your request (or suggests an alternative). Your scooter is then held for you for ${hoursLabel(s.hold_expiry_hours)}. Pay the advance by UPI and share the transaction reference (UTR). Once we verify the payment, your booking is confirmed.`,
    },
    {
      icon: KeyRound,
      title: "Pick up, ride, return",
      body: "Show your original documents, inspect the scooter with us (fuel, odometer, any existing marks) and ride off with helmets. On return we inspect it again, settle any balance, and refund your security deposit.",
    },
  ];

  return (
    <>
      <PageIntro
        eyebrow="How it works"
        title="Four simple steps from request to ride"
        lead="We run a small, owner-managed fleet, so every request is checked by a person. Here's exactly what happens — and what to bring."
      >
        <Reveal delay={0.25}>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/scooters" className={cn(buttonVariants({ size: "lg" }), "h-11 rounded-full px-6")}>Get an instant quote</Link>
            <Link href="/my-booking" className={cn(buttonVariants({ variant: "outline", size: "lg" }), "h-11 rounded-full px-6")}>Track a booking</Link>
          </div>
        </Reveal>
      </PageIntro>

      {/* steps */}
      <section className="container-page pb-20">
        <ol className="grid gap-6 md:grid-cols-2">
          {steps.map((st, i) => (
            <Reveal as="li" key={st.title} delay={(i % 2) * 0.08}>
              <article className="relative h-full overflow-hidden rounded-[1.75rem] border bg-card p-7 sm:p-9">
                <span aria-hidden className="absolute -top-6 -right-2 font-display text-[9rem] leading-none font-semibold text-primary/[0.07]">
                  {i + 1}
                </span>
                <span className="flex size-12 items-center justify-center rounded-2xl bg-primary text-primary-foreground">
                  <st.icon className="size-5" aria-hidden />
                </span>
                <p className="mt-6 text-xs font-semibold tracking-[0.16em] text-muted-foreground uppercase">Step {i + 1}</p>
                <h2 className="mt-1 font-display text-2xl leading-tight font-medium sm:text-3xl">{st.title}</h2>
                <p className="mt-3 text-muted-foreground text-pretty">{st.body}</p>
              </article>
            </Reveal>
          ))}
        </ol>
      </section>

      {/* documents */}
      <section className="border-y bg-card/50 py-20">
        <div className="container-page grid gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16">
          <Reveal>
            <span className="flex size-12 items-center justify-center rounded-2xl bg-gold/20 text-[#7a5523] dark:text-gold"><FileText className="size-5" aria-hidden /></span>
            <h2 className="mt-5 font-display text-3xl font-medium sm:text-4xl">Documents you&apos;ll need</h2>
            <p className="mt-3 text-muted-foreground">We check the originals at pickup or delivery — before the keys are handed over.</p>
          </Reveal>
          <Reveal delay={0.08} className="rounded-[1.75rem] border bg-background p-6 text-lg sm:p-8">
            <Paragraphs text={s.required_documents} empty="Our document requirements will be listed here shortly. Please bring your driving licence and a government photo ID." />
            <p className="mt-5 border-t pt-5 text-sm text-muted-foreground">International visitors: carry your home licence together with an International Driving Permit.</p>
          </Reveal>
        </div>
      </section>

      {/* pricing */}
      <section className="container-page grid gap-10 py-20 lg:grid-cols-2 lg:gap-16">
        <Reveal>
          <p className="eyebrow">Pricing</p>
          <h2 className="mt-3 font-display text-3xl font-medium text-balance sm:text-4xl">How your rental is priced</h2>
          <p className="mt-4 text-muted-foreground">
            Every vehicle has its own daily rate, and the rate can change by date — weekends, festivals and peak season can cost more, the monsoon often less. Your quote shows the rate for each day so you can see exactly why it adds up the way it does.
          </p>
          <p className="mt-4 text-muted-foreground">Once your booking is confirmed, its price is locked — later price changes never affect it.</p>
        </Reveal>
        <Reveal delay={0.08}>
          <ul className="divide-y rounded-[1.75rem] border bg-card">
            <li className="flex gap-4 p-6">
              <Timer className="mt-1 size-5 shrink-0 text-primary" aria-hidden />
              <div>
                <p className="font-semibold">{s.billing_mode === "rolling_24h" ? "Rolling 24-hour blocks" : "Calendar days"}</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {s.billing_mode === "rolling_24h"
                    ? "A day is 24 hours from your pickup time — pick up at 10 AM, return by 10 AM the next day for one day."
                    : `Each calendar day you have the vehicle counts as a day (day changes at ${s.calendar_day_cutoff}).`}
                </p>
              </div>
            </li>
            <li className="flex gap-4 p-6">
              <ShieldCheck className="mt-1 size-5 shrink-0 text-primary" aria-hidden />
              <div>
                <p className="font-semibold">{grace > 0 ? `${pluralize(grace, "minute")} grace period` : "No grace period"}</p>
                <p className="mt-1 text-sm text-muted-foreground">{grace > 0 ? `Running a little late? The first ${pluralize(grace, "minute")} past a block are free. ` : ""}{partial}</p>
              </div>
            </li>
            {s.late_fee_per_hour > 0 && (
              <li className="flex gap-4 p-6">
                <Timer className="mt-1 size-5 shrink-0 text-coral" aria-hidden />
                <div>
                  <p className="font-semibold">Late returns</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Unplanned late returns are charged at {formatINR(s.late_fee_per_hour)} per hour{s.late_fee_cap_per_day ? `, up to ${formatINR(s.late_fee_cap_per_day)} per day` : ""}. Message us before your return time to extend instead.
                  </p>
                </div>
              </li>
            )}
            <li className="flex gap-4 p-6">
              <Wallet className="mt-1 size-5 shrink-0 text-primary" aria-hidden />
              <div>
                <p className="font-semibold">Refundable security deposit</p>
                <p className="mt-1 text-sm text-muted-foreground">Each vehicle lists its deposit. It&apos;s collected at pickup and refunded after the return inspection, less any agreed deductions.</p>
              </div>
            </li>
          </ul>
        </Reveal>
      </section>

      {/* payment */}
      <section className="bg-lagoon-deep py-20 text-sand">
        <div className="container-page grid gap-10 lg:grid-cols-2 lg:gap-16">
          <Reveal>
            <p className="text-xs font-semibold tracking-[0.18em] text-gold uppercase">Payment policy</p>
            <h2 className="mt-3 font-display text-3xl font-medium text-balance sm:text-4xl">
              {s.advance_percent > 0 ? `${s.advance_percent}% advance to confirm. The rest when you ride.` : "Pay when you ride."}
            </h2>
            <p className="mt-4 text-sand/75">
              We never charge you automatically. After we approve your request, pay the advance by UPI and send us the UTR / transaction reference.
              {s.advance_min_amount > 0 ? ` The minimum advance is ${formatINR(s.advance_min_amount)}.` : ""} Your booking is confirmed only after we verify the payment.
            </p>
          </Reveal>
          <Reveal delay={0.08} className="space-y-4">
            <div className="rounded-[1.5rem] border border-sand/15 bg-white/5 p-6">
              <p className="font-semibold">Balance</p>
              <div className="mt-2 text-sm text-sand/80"><Paragraphs text={s.balance_policy} empty="The balance is collected at pickup or delivery." /></div>
            </div>
            <div className="rounded-[1.5rem] border border-sand/15 bg-white/5 p-6">
              <p className="font-semibold">Hold period</p>
              <p className="mt-2 text-sm text-sand/80">
                Approved scooters are held for {hoursLabel(s.hold_expiry_hours)}. If the advance isn&apos;t received in that time, the hold lapses and the scooter is released to other riders.
              </p>
            </div>
            <div className="rounded-[1.5rem] border border-sand/15 bg-white/5 p-6">
              <p className="font-semibold">Cancellations</p>
              <p className="mt-2 text-sm text-sand/80">
                See our <Link href="/terms#cancellation" className="font-semibold text-gold underline-offset-4 hover:underline">cancellation policy</Link>. You can request a cancellation from “My Booking”.
              </p>
            </div>
          </Reveal>
        </div>
      </section>

      {/* delivery */}
      <section className="container-page grid gap-10 py-20 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16">
        <Reveal>
          <p className="eyebrow">Pickup &amp; delivery</p>
          <h2 className="mt-3 font-display text-3xl font-medium text-balance sm:text-4xl">Collect from the shop, or we bring it to your stay</h2>
          <div className="mt-6 space-y-4">
            <div className="flex gap-4">
              <Store className="mt-1 size-5 shrink-0 text-primary" aria-hidden />
              <p className="text-muted-foreground"><b className="font-semibold text-foreground">Shop pickup</b> — free. {s.shop_address ? `We're at ${s.shop_address}.` : ""} {s.opening_hours ? `Open ${s.opening_hours}.` : ""}</p>
            </div>
            <div className="flex gap-4">
              <Hotel className="mt-1 size-5 shrink-0 text-primary" aria-hidden />
              <p className="text-muted-foreground">
                <b className="font-semibold text-foreground">Hotel delivery &amp; collection</b> —{" "}
                {s.delivery_enabled
                  ? `available in the zones below${s.delivery_min_hours ? ` for rentals of ${hoursLabel(s.delivery_min_hours)} or more` : ""}. Choose a time slot when booking; our staff checks your documents at handover.`
                  : "currently unavailable. Please collect from the shop."}
              </p>
            </div>
          </div>
        </Reveal>
        {s.delivery_enabled && zones.length > 0 && (
          <Reveal delay={0.08}>
            <ul className="divide-y rounded-[1.75rem] border bg-card">
              {zones.map((z) => (
                <li key={z.id} className="flex flex-wrap items-start justify-between gap-3 p-5 sm:p-6">
                  <div className="min-w-0">
                    <p className="font-semibold">{z.name}</p>
                    {z.description && <p className="mt-1 text-sm text-muted-foreground">{z.description}</p>}
                    {z.areas.length > 0 && <p className="mt-1 text-xs text-muted-foreground">{z.areas.join(" · ")}</p>}
                  </div>
                  <div className="text-right text-sm tabular">
                    <p>Delivery {formatINR(z.delivery_fee)}</p>
                    <p className="text-muted-foreground">Collection {formatINR(z.collection_fee)}</p>
                  </div>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-muted-foreground">Charges are added to your quotation automatically when you choose delivery.</p>
          </Reveal>
        )}
      </section>

      <RentCta title="Ready when you are. Rent your scooter today." />
    </>
  );
}
