"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import {
  AlertTriangle, ArrowRight, Bike, CalendarClock, Check, Copy, Hotel, Loader2, MapPin, MessageCircle, RefreshCw, Search, Smartphone, Star, Store,
} from "lucide-react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SmartImage } from "@/components/shared/smart-image";
import { QuoteBreakdown } from "@/components/shared/quote-breakdown";
import { StatusBadge } from "@/components/shared/status-badge";
import { lookupBooking, type LookupResult } from "@/features/booking/actions";
import { whatsappLink } from "@/features/whatsapp/templates";
import { BOOKING_STATUS, PAYMENT_STATUS, TERMINAL_STATUSES } from "@/lib/status";
import { formatDateTime, formatINR, formatRelative } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { BookingStatus, PaymentStatus } from "@/types/db";
import { isBookingStatus, StatusTimeline } from "./status-timeline";
import { RequestDialog } from "./request-dialog";
import { RentalPass } from "./rental-pass";

export interface TrackerSettings {
  businessName: string;
  whatsappNumber: string;
  phone: string;
  upiId: string;
  upiPayeeName: string;
  pickupInstructions: string;
  returnInstructions: string;
  cancellationPolicy: string;
  balancePolicy: string;
  shopAddress: string;
  shopMapUrl: string;
}

function CopyButton({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setCopied(true);
          setTimeout(() => setCopied(false), 1600);
        } catch {
          toast.error("Couldn't copy — please copy it manually.");
        }
      }}
      className="inline-flex size-8 items-center justify-center rounded-full hover:bg-muted"
      aria-label={copied ? "Copied" : `Copy ${label}`}
    >
      {copied ? <Check className="size-4 text-primary" /> : <Copy className="size-4" />}
    </button>
  );
}

function Section({ title, children, className }: { title: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-[1.5rem] border bg-card p-5 sm:p-7", className)}>
      <h3 className="font-display text-xl font-medium">{title}</h3>
      <div className="mt-4">{children}</div>
    </section>
  );
}

export function BookingTracker({ initialRef, settings }: { initialRef: string; settings: TrackerSettings }) {
  const [reference, setReference] = useState(initialRef);
  const [phone, setPhone] = useState("");
  const [result, setResult] = useState<LookupResult | null>(null);
  const [lookedUpPhone, setLookedUpPhone] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [pending, start] = useTransition();
  const resultRef = useRef<HTMLDivElement>(null);
  const phoneRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (initialRef) phoneRef.current?.focus();
  }, [initialRef]);

  function run(ref: string, ph: string, quiet = false) {
    start(async () => {
      const res = await lookupBooking({ reference: ref, phone: ph });
      if (res.ok) {
        setResult(res.data);
        setLookedUpPhone(ph);
        setError(null);
        setFieldErrors({});
        window.history.replaceState(null, "", `/my-booking?ref=${encodeURIComponent(res.data.reference)}`);
        if (!quiet) requestAnimationFrame(() => resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
        else toast.success("Booking status refreshed");
      } else {
        setError(res.error);
        setFieldErrors(res.fieldErrors ?? {});
        if (quiet) toast.error(res.error);
      }
    });
  }

  return (
    <div className="space-y-10">
      {!result && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            run(reference, phone);
          }}
          className="grid gap-4 rounded-[1.75rem] border bg-card p-5 sm:grid-cols-[1fr_1fr_auto] sm:items-end sm:p-7"
          aria-label="Find your booking"
        >
          <div className="space-y-1.5">
            <Label htmlFor="trk-ref">Booking reference</Label>
            <Input
              id="trk-ref"
              value={reference}
              onChange={(e) => setReference(e.target.value.toUpperCase())}
              placeholder="GK2612-AB3CD"
              required
              autoCapitalize="characters"
              autoComplete="off"
              className="h-12 font-mono text-base tracking-wider uppercase"
              aria-invalid={!!fieldErrors.reference}
              aria-describedby={fieldErrors.reference ? "trk-ref-err" : undefined}
            />
            {fieldErrors.reference && <p id="trk-ref-err" className="text-xs text-destructive">{fieldErrors.reference}</p>}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="trk-phone">Mobile number used to book</Label>
            <Input
              ref={phoneRef}
              id="trk-phone"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="98765 43210"
              required
              className="h-12 text-base"
              aria-invalid={!!fieldErrors.phone}
            />
            {fieldErrors.phone && <p className="text-xs text-destructive">{fieldErrors.phone}</p>}
          </div>
          <Button type="submit" disabled={pending} className="h-12 rounded-full px-7 text-base">
            {pending ? <Loader2 className="size-4 animate-spin" /> : <Search className="size-4" />} Find booking
          </Button>
          {error && (
            <p role="alert" className="rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive sm:col-span-3">
              {error}
            </p>
          )}
        </form>
      )}

      {result && (
        <div ref={resultRef} className="scroll-mt-28">
          <BookingResult
            b={result}
            phone={lookedUpPhone}
            settings={settings}
            pending={pending}
            onRefresh={() => run(result.reference, lookedUpPhone, true)}
            onReset={() => {
              setResult(null);
              setPhone("");
              setReference("");
              window.history.replaceState(null, "", "/my-booking");
            }}
          />
        </div>
      )}
    </div>
  );
}

function BookingResult({
  b,
  phone,
  settings,
  pending,
  onRefresh,
  onReset,
}: {
  b: LookupResult;
  phone: string;
  settings: TrackerSettings;
  pending: boolean;
  onRefresh: () => void;
  onReset: () => void;
}) {
  const status: BookingStatus = isBookingStatus(b.status) ? b.status : "new_request";
  const meta = BOOKING_STATUS[status];
  const pay = PAYMENT_STATUS[(b.payment_status as PaymentStatus)] ?? PAYMENT_STATUS.unpaid;
  const advanceDue = Math.max(0, Number(b.advance_required) - Number(b.amount_paid));
  const terminal = TERMINAL_STATUSES.includes(status);
  const canCancel = !terminal && !["handed_over", "active", "returned"].includes(status);
  const canExtend = ["confirmed", "handed_over", "active"].includes(status);
  const wa = (text: string) => whatsappLink(settings.whatsappNumber, text);
  const waGeneral = wa(`Hi ${settings.businessName}, this is about my booking ${b.reference}.`);
  const waUtr = wa(`Hi ${settings.businessName}, I have paid the advance of ${formatINR(advanceDue)} for booking ${b.reference}. UTR / transaction reference: `);
  const delivery = b.delivery_details ?? null;
  const proposal = b.alternative_proposal;
  const upiLink =
    settings.upiId && advanceDue > 0
      ? `upi://pay?pa=${encodeURIComponent(settings.upiId)}&pn=${encodeURIComponent(settings.upiPayeeName || settings.businessName)}&am=${advanceDue.toFixed(2)}&cu=INR&tn=${encodeURIComponent(`Advance ${b.reference}`)}`
      : null;
  const [now] = useState(() => Date.now());
  const holdExpired = b.hold_expires_at ? new Date(b.hold_expires_at).getTime() < now : false;

  return (
    <div className="space-y-6">
      {/* header */}
      <div className="overflow-hidden rounded-[1.75rem] border bg-card">
        <div className="grid gap-6 p-5 sm:grid-cols-[auto_1fr] sm:p-7">
          <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl bg-muted sm:w-48">
            <SmartImage src={b.vehicle.image} alt={b.vehicle.name} label={b.vehicle.name} fill sizes="(min-width: 640px) 192px, 100vw" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-sm tracking-wider text-muted-foreground">{b.reference}</span>
              <CopyButton value={b.reference} label="booking reference" />
              <StatusBadge tone={meta.tone}>{meta.customer}</StatusBadge>
            </div>
            <h2 className="mt-2 font-display text-3xl leading-tight font-medium sm:text-4xl">{b.vehicle.name}</h2>
            <p className="mt-1 text-sm text-muted-foreground">Booked by {b.customer_name || "you"} · requested {formatDateTime(b.created_at)}</p>
            <dl className="mt-5 grid gap-4 text-sm sm:grid-cols-2">
              <div className="flex gap-3">
                <CalendarClock className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
                <div>
                  <dt className="text-xs text-muted-foreground">Pickup</dt>
                  <dd className="font-medium">{formatDateTime(b.pickup_at)}</dd>
                  <dd className="text-xs text-muted-foreground">{b.pickup_mode === "delivery" ? "Delivered to your stay" : "At our shop"}</dd>
                </div>
              </div>
              <div className="flex gap-3">
                <CalendarClock className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
                <div>
                  <dt className="text-xs text-muted-foreground">Return</dt>
                  <dd className="font-medium">{formatDateTime(b.return_at)}</dd>
                  <dd className="text-xs text-muted-foreground">{b.return_mode === "delivery" ? "Collected from your stay" : "At our shop"}</dd>
                </div>
              </div>
            </dl>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 border-t bg-muted/40 px-5 py-3 sm:px-7">
          <Button variant="ghost" size="sm" onClick={onRefresh} disabled={pending} className="rounded-full">
            <RefreshCw className={cn("size-3.5", pending && "animate-spin")} /> Refresh status
          </Button>
          <Button variant="ghost" size="sm" onClick={onReset} className="rounded-full">
            <Search className="size-3.5" /> Look up another booking
          </Button>
        </div>
      </div>

      {/* rental pass: only once payment is verified and the booking is confirmed */}
      {b.pass_token && (
        <RentalPass b={{ ...b, pass_token: b.pass_token }} businessName={settings.businessName} />
      )}

      {/* what happens next */}
      {status === "awaiting_payment" && (
        <section className="rounded-[1.75rem] border-2 border-gold/60 bg-gold/[0.08] p-5 sm:p-7" aria-labelledby="pay-now">
          <p className="eyebrow text-[#7a5523] dark:text-gold">Approved — action needed</p>
          <h3 id="pay-now" className="mt-2 font-display text-2xl font-medium sm:text-3xl">
            Pay the advance of {formatINR(advanceDue)} to confirm
          </h3>
          <p className="mt-2 text-muted-foreground">
            {b.hold_expires_at ? (
              holdExpired ? (
                <>The hold time has passed — message us to check whether the vehicle is still available.</>
              ) : (
                <>
                  Your vehicle is held until <b className="font-semibold text-foreground">{formatDateTime(b.hold_expires_at)}</b> ({formatRelative(b.hold_expires_at)}).
                </>
              )
            ) : (
              "Your vehicle is temporarily held for you."
            )}{" "}
            Your booking is confirmed only after we verify the payment.
          </p>
          {settings.upiId ? (
            <div className="mt-5 grid gap-4 sm:grid-cols-[1fr_auto] sm:items-center">
              <div className="rounded-2xl border bg-background p-4">
                <p className="text-xs text-muted-foreground">UPI ID{settings.upiPayeeName ? ` · ${settings.upiPayeeName}` : ""}</p>
                <p className="mt-1 flex items-center gap-1 font-mono text-lg break-all">
                  {settings.upiId}
                  <CopyButton value={settings.upiId} label="UPI ID" />
                </p>
                <p className="mt-1 text-xs text-muted-foreground">Add “{b.reference}” in the payment note.</p>
              </div>
              <div className="flex flex-col gap-2">
                {upiLink && (
                  <a href={upiLink} className={cn(buttonVariants({ size: "lg" }), "h-11 rounded-full px-5 sm:hidden")}>
                    <Smartphone className="size-4" /> Open UPI app
                  </a>
                )}
                <a href={waUtr} target="_blank" rel="noreferrer" className={cn(buttonVariants({ variant: "outline", size: "lg" }), "h-11 rounded-full px-5")}>
                  <MessageCircle className="size-4" /> Send UTR on WhatsApp
                </a>
              </div>
            </div>
          ) : (
            <a href={waGeneral} target="_blank" rel="noreferrer" className={cn(buttonVariants({ size: "lg" }), "mt-5 h-11 rounded-full px-5")}>
              <MessageCircle className="size-4" /> Ask us for payment details
            </a>
          )}
          <p className="mt-4 text-xs text-muted-foreground">After paying, share the UTR / transaction reference so we can verify it. We never charge you automatically.</p>
        </section>
      )}

      {(status === "new_request" || status === "pending_confirmation") && !proposal && (
        <Callout tone="info" title="We're checking availability">
          Your request has reached our team. We&apos;ll approve it, or suggest an alternative, as soon as possible — usually within a few hours during opening times. No payment is needed yet.
        </Callout>
      )}
      {status === "quotation_sent" && (
        <Callout tone="gold" title="Your quotation is ready">
          Please review the itemised quotation below{b.quote_valid_until ? ` — valid until ${formatDateTime(b.quote_valid_until)}` : ""}. Reply on WhatsApp to go ahead and we&apos;ll approve and hold your vehicle.
        </Callout>
      )}
      {proposal && proposal.message && (
        <Callout tone="gold" title="We've suggested an alternative">
          <p className="whitespace-pre-line">{proposal.message}</p>
          {(proposal.vehicle_name || proposal.pickup || proposal.return) && (
            <ul className="mt-3 space-y-1 text-sm">
              {proposal.vehicle_name && <li><b className="font-semibold">Vehicle:</b> {proposal.vehicle_name}</li>}
              {proposal.pickup && <li><b className="font-semibold">Pickup:</b> {proposal.pickup}</li>}
              {proposal.return && <li><b className="font-semibold">Return:</b> {proposal.return}</li>}
            </ul>
          )}
          <a href={wa(`Hi ${settings.businessName}, about the alternative for booking ${b.reference}: `)} target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline">
            Reply on WhatsApp <ArrowRight className="size-3.5" />
          </a>
        </Callout>
      )}
      {status === "confirmed" && (
        <Callout tone="success" title="You're all set">
          Your booking is confirmed. {Math.max(0, Number(b.total_amount) - Number(b.amount_paid)) > 0 && <>Balance due: <b className="font-semibold">{formatINR(Math.max(0, Number(b.total_amount) - Number(b.amount_paid)))}</b>. </>}
          Bring your original driving licence and photo ID{Number(b.deposit_amount) > 0 ? `, plus the refundable deposit of ${formatINR(b.deposit_amount)}` : ""}.
        </Callout>
      )}
      {(status === "handed_over" || status === "active") && (
        <Callout tone="brand" title="Enjoy the ride">
          Your return is due {formatDateTime(b.return_at)}. Want more time? Request an extension below before your return time. In case of a breakdown, call or WhatsApp us straight away.
        </Callout>
      )}
      {status === "returned" && (
        <Callout tone="gold" title="Vehicle returned — thank you">We&apos;re completing the return inspection and settling any balance and your deposit refund.</Callout>
      )}
      {status === "completed" && (
        <Callout tone="success" title="Thanks for riding with us">
          Your rental is complete.{" "}
          <Link href={`/reviews?ref=${encodeURIComponent(b.reference)}#leave-a-review`} className="inline-flex items-center gap-1 font-semibold text-primary hover:underline">
            <Star className="size-3.5" /> Leave a review
          </Link>
        </Callout>
      )}
      {status === "rejected" && (
        <Callout tone="danger" title="We couldn't accept this request">
          {b.rejection_reason || "The vehicle isn't available for these dates."} Try other dates or vehicles, or message us for help.
        </Callout>
      )}
      {status === "cancelled" && (
        <Callout tone="danger" title="This booking was cancelled">
          {b.cancellation_reason || "If you made a payment, refunds follow our cancellation policy."}
        </Callout>
      )}
      {status === "expired" && (
        <Callout tone="danger" title="The hold expired">
          The advance wasn&apos;t received within the hold time, so the vehicle was released. Message us — we&apos;ll try to rebook you.
        </Callout>
      )}
      {status === "no_show" && <Callout tone="danger" title="Marked as no-show">Please contact us if you think this is a mistake.</Callout>}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <div className="space-y-6">
          <Section title="Progress">
            <StatusTimeline status={status} history={b.history ?? []} createdAt={b.created_at} />
          </Section>

          {(b.pickup_mode === "delivery" || b.return_mode === "delivery") && delivery && (
            <Section title="Delivery details">
              <ul className="space-y-2 text-sm">
                {delivery.hotel_name && <li className="flex gap-2"><Hotel className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />{delivery.hotel_name}</li>}
                {delivery.address && <li className="flex gap-2"><MapPin className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />{delivery.address}</li>}
                {delivery.slot && <li className="flex gap-2"><CalendarClock className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />Slot {delivery.slot}</li>}
                {delivery.maps_link && /^https?:\/\//i.test(delivery.maps_link) && (
                  <li><a href={delivery.maps_link} target="_blank" rel="noreferrer" className="font-semibold text-primary hover:underline">Location link</a></li>
                )}
              </ul>
            </Section>
          )}

          {b.pickup_mode === "shop" && settings.shopAddress && !terminal && (
            <Section title="Where to collect">
              <p className="flex gap-2 text-sm"><Store className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />{settings.shopAddress}</p>
              {settings.shopMapUrl && (
                <a href={settings.shopMapUrl} target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline">
                  Open in Google Maps <ArrowRight className="size-3.5" />
                </a>
              )}
            </Section>
          )}
        </div>

        <div className="space-y-6">
          <Section title="Quotation">
            <div className="mb-4 flex items-center justify-between gap-3">
              <span className="text-sm text-muted-foreground">Payment status</span>
              <StatusBadge tone={pay.tone}>{pay.label}</StatusBadge>
            </div>
            <QuoteBreakdown
              items={(b.items ?? []).map((i) => ({ ...i, amount: Number(i.amount), unit_amount: Number(i.unit_amount) }))}
              chargeableDays={Number(b.chargeable_days) || undefined}
              total={Number(b.total_amount)}
              deposit={Number(b.deposit_amount)}
              advance={Number(b.advance_required)}
              paid={Number(b.amount_paid)}
              notes={[
                ...(Number(b.amount_refunded) > 0 ? [`Refunded so far: ${formatINR(b.amount_refunded)}`] : []),
                "Only payments verified by our team are shown as paid.",
              ]}
            />
            {settings.balancePolicy && <p className="mt-4 border-t pt-4 text-xs text-muted-foreground">{settings.balancePolicy}</p>}
          </Section>
        </div>
      </div>

      {!terminal && (settings.pickupInstructions || settings.returnInstructions) && (
        <div className="grid gap-6 md:grid-cols-2">
          {settings.pickupInstructions && (
            <Section title="Pickup instructions">
              <p className="text-sm whitespace-pre-line text-muted-foreground">{settings.pickupInstructions}</p>
            </Section>
          )}
          {settings.returnInstructions && (
            <Section title="Return instructions">
              <p className="text-sm whitespace-pre-line text-muted-foreground">{settings.returnInstructions}</p>
            </Section>
          )}
        </div>
      )}

      {settings.cancellationPolicy && !terminal && (
        <details className="group rounded-[1.5rem] border bg-card p-5 sm:px-7">
          <summary className="cursor-pointer list-none font-display text-lg font-medium marker:hidden">
            <span className="flex items-center justify-between">Cancellation policy <span className="text-sm text-muted-foreground group-open:hidden">Show</span><span className="hidden text-sm text-muted-foreground group-open:inline">Hide</span></span>
          </summary>
          <p className="mt-3 text-sm whitespace-pre-line text-muted-foreground">{settings.cancellationPolicy}</p>
        </details>
      )}

      {/* actions */}
      <div className="flex flex-col gap-3 rounded-[1.5rem] border border-dashed p-5 sm:flex-row sm:flex-wrap sm:items-center sm:p-6">
        {settings.whatsappNumber && (
          <a href={waGeneral} target="_blank" rel="noreferrer" className={cn(buttonVariants({ size: "lg" }), "h-11 rounded-full bg-[#1f9e55] px-5 text-white hover:bg-[#1a8a4a]")}>
            <MessageCircle className="size-4" /> WhatsApp us about {b.reference}
          </a>
        )}
        {canExtend && (
          <RequestDialog kind="extension" reference={b.reference} name={b.customer_name} phone={phone} currentReturn={formatDateTime(b.return_at)} />
        )}
        {canCancel && <RequestDialog kind="cancellation" reference={b.reference} name={b.customer_name} phone={phone} policy={settings.cancellationPolicy} />}
        {status === "completed" && (
          <Link href={`/reviews?ref=${encodeURIComponent(b.reference)}#leave-a-review`} className={cn(buttonVariants({ variant: "outline", size: "lg" }), "h-11 rounded-full px-5")}>
            <Star className="size-4" /> Leave a review
          </Link>
        )}
        {(terminal && status !== "completed") && (
          <Link href="/scooters" className={cn(buttonVariants({ variant: "outline", size: "lg" }), "h-11 rounded-full px-5")}>
            <Bike className="size-4" /> Find another scooter
          </Link>
        )}
        {settings.phone && (
          <a href={`tel:${settings.phone.replace(/[^\d+]/g, "")}`} className="text-sm font-semibold text-muted-foreground hover:text-foreground sm:ml-auto">
            Or call {settings.phone}
          </a>
        )}
      </div>
    </div>
  );
}

function Callout({ tone, title, children }: { tone: "info" | "gold" | "success" | "danger" | "brand"; title: string; children: React.ReactNode }) {
  const styles = {
    info: "border-sky-200 bg-sky-50/70 dark:border-sky-900 dark:bg-sky-950/30",
    gold: "border-gold/50 bg-gold/[0.08]",
    success: "border-primary/30 bg-primary/[0.06]",
    brand: "border-primary/30 bg-primary/[0.06]",
    danger: "border-destructive/30 bg-destructive/[0.06]",
  }[tone];
  return (
    <section className={cn("rounded-[1.5rem] border p-5 sm:p-6", styles)}>
      <h3 className="flex items-center gap-2 font-display text-xl font-medium">
        {tone === "danger" && <AlertTriangle className="size-5 text-destructive" aria-hidden />}
        {title}
      </h3>
      <div className="mt-2 text-muted-foreground">{children}</div>
    </section>
  );
}
