"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { toast } from "sonner";
import { ArrowLeft, ArrowRight, ChevronUp, Loader2, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { formatINR } from "@/lib/format";
import { getQuote, submitBookingRequest } from "@/features/booking/actions";
import type { SearchWindow } from "@/features/fleet-public/lib";
import { AvailabilityPill, QuotePanel, type QuoteState } from "./quote-panel";
import { DatesStep, DetailsStep, ExtrasStep, PickupStep, ReviewStep } from "./steps";
import { WizardProgress } from "./wizard-progress";
import { STEPS, WA_STORAGE_PREFIX, emptyDetails, quoteInput, stepOfField, submission, validateStep, type Errors, type WizardData, type WizardState } from "./wizard-model";

/** Why the current inputs can't be quoted yet (shown instead of a quote), or null. */
function idleReason(p: ReturnType<typeof quoteInput>): string | null {
  if (!p.pickupDate || !p.returnDate) return "Choose your pickup and return dates to see a quote.";
  if (`${p.returnDate}T${p.returnTime}` <= `${p.pickupDate}T${p.pickupTime}`) return "Return must be after pickup to calculate a quote.";
  if (p.pickupMode === "delivery" && !p.pickupZoneId) return "Choose your delivery area to include the delivery fee.";
  if (p.returnMode === "delivery" && !p.returnZoneId) return "Choose the collection area to include the collection fee.";
  return null;
}

export function BookingWizard({ data, initial }: { data: WizardData; initial: SearchWindow }) {
  const router = useRouter();
  const reduce = useReducedMotion();
  const rootRef = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState(0);
  const [reached, setReached] = useState(0);
  const [direction, setDirection] = useState(1);
  const [errors, setErrors] = useState<Errors>({});
  const [sheetOpen, setSheetOpen] = useState(false);
  const [submitting, startSubmit] = useTransition();
  const [s, setS] = useState<WizardState>(() => ({
    ...initial,
    pickupMode: "shop",
    pickupZoneId: "",
    delivery: emptyDetails(),
    returnChoice: "same",
    collectionSameAsDelivery: true,
    returnZoneId: "",
    collection: emptyDetails(),
    extras: {},
    couponInput: "",
    couponCode: null,
    fullName: "",
    phone: "",
    email: "",
    riders: 1,
    specialInstructions: "",
    acceptTerms: false,
    website: "",
  }));

  const update = useCallback((patch: Partial<WizardState>) => {
    setS((prev) => ({ ...prev, ...patch }));
    // clear errors for fields being edited
    setErrors((prev) => {
      const keys = Object.keys(patch);
      if (!Object.keys(prev).some((k) => keys.some((p) => k === p || k.startsWith(`${p}.`)))) return prev;
      const next = { ...prev };
      for (const k of Object.keys(next)) if (keys.some((p) => k === p || k.startsWith(`${p}.`))) delete next[k];
      return next;
    });
  }, []);

  /* ---------------- live quote (debounced, latest-wins) ---------------- */
  const input = useMemo(() => quoteInput(s, data.vehicle.id), [s, data.vehicle.id]);
  const inputKey = JSON.stringify(input);
  const idle = idleReason(input);
  const [resolved, setResolved] = useState<{ key: string; data: QuoteState["data"]; error: string | null }>({ key: "", data: null, error: null });
  const reqId = useRef(0);

  useEffect(() => {
    const id = ++reqId.current; // invalidates any in-flight response
    if (idle) return;
    const parsed = JSON.parse(inputKey) as ReturnType<typeof quoteInput>;
    const t = window.setTimeout(async () => {
      try {
        const res = await getQuote(parsed);
        if (id !== reqId.current) return;
        setResolved(res.ok ? { key: inputKey, data: res.data, error: null } : { key: inputKey, data: null, error: res.error });
      } catch {
        if (id !== reqId.current) return;
        setResolved({ key: inputKey, data: null, error: "Couldn't reach the server — check your connection and try again." });
      }
    }, 400);
    return () => window.clearTimeout(t);
  }, [inputKey, idle]);

  const q: QuoteState = {
    data: resolved.data,
    error: idle ? null : resolved.error,
    loading: !idle && resolved.key !== inputKey,
    idle,
  };

  /* ---------------- navigation ---------------- */
  const scrollToTop = () => {
    const el = rootRef.current;
    if (!el) return;
    const top = el.getBoundingClientRect().top + window.scrollY - 96;
    if (window.scrollY > top) window.scrollTo({ top, behavior: reduce ? "auto" : "smooth" });
  };

  const goTo = (i: number) => {
    setDirection(i > step ? 1 : -1);
    setStep(i);
    setReached((r) => Math.max(r, i));
    scrollToTop();
  };

  const next = () => {
    const e = validateStep(step, s, data.today);
    if (Object.keys(e).length) {
      setErrors(e);
      toast.error(Object.values(e)[0]);
      return;
    }
    if (step === 0 && q.error) {
      toast.error(q.error);
      return;
    }
    goTo(Math.min(step + 1, STEPS.length - 1));
  };

  const back = () => goTo(Math.max(0, step - 1));

  /* ---------------- submit ---------------- */
  const blocked = Boolean(q.error) || (q.data ? !q.data.available : false);

  const submit = () => {
    for (let i = 0; i < 4; i++) {
      const e = validateStep(i, s, data.today);
      if (Object.keys(e).length) {
        setErrors(e);
        goTo(i);
        toast.error(Object.values(e)[0]);
        return;
      }
    }
    startSubmit(async () => {
      const res = await submitBookingRequest(submission(s, data.vehicle.id));
      if (res.ok) {
        try {
          sessionStorage.setItem(`${WA_STORAGE_PREFIX}${res.data.reference}`, res.data.whatsappUrl);
        } catch {
          /* storage may be unavailable (private mode) — the next page rebuilds the link */
        }
        router.push(`/book/requested?ref=${encodeURIComponent(res.data.reference)}`);
        return;
      }
      toast.error(res.error);
      if (res.fieldErrors && Object.keys(res.fieldErrors).length) {
        setErrors(res.fieldErrors);
        const first = Math.min(...Object.keys(res.fieldErrors).map(stepOfField));
        if (first < STEPS.length - 1) goTo(first);
      }
    });
  };

  const stepProps = { s, update, errors, data };
  const quote = q.data?.quote;

  return (
    <div ref={rootRef} className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-12 xl:grid-cols-[minmax(0,1fr)_420px]">
      <div className="min-w-0 pb-28 lg:pb-0">
        <WizardProgress step={step} reached={reached} onSelect={goTo} />

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (step === STEPS.length - 1) submit();
            else next();
          }}
          noValidate
          aria-label={`Booking request — ${STEPS[step].title}`}
        >
          <div className="relative min-h-[420px]">
            <AnimatePresence mode="wait" initial={false} custom={direction}>
              <motion.div
                key={step}
                custom={direction}
                initial={reduce ? false : { opacity: 0, x: direction * 28 }}
                animate={{ opacity: 1, x: 0 }}
                exit={reduce ? undefined : { opacity: 0, x: direction * -28 }}
                transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
              >
                {step === 0 && <DatesStep {...stepProps} />}
                {step === 1 && <PickupStep {...stepProps} />}
                {step === 2 && <ExtrasStep {...stepProps} couponError={quote?.coupon_error} couponApplied={quote?.coupon_applied} />}
                {step === 3 && <DetailsStep {...stepProps} />}
                {step === 4 && <ReviewStep {...stepProps} goTo={goTo} />}
              </motion.div>
            </AnimatePresence>
          </div>

          <div className="mt-10 flex items-center justify-between gap-3 border-t pt-6">
            {step > 0 ? (
              <Button type="button" variant="ghost" className="h-12 rounded-full px-5" onClick={back}>
                <ArrowLeft className="size-4" /> Back
              </Button>
            ) : (
              <span />
            )}
            {step < STEPS.length - 1 ? (
              <Button type="submit" className="h-12 rounded-full px-7 text-base">
                Continue <ArrowRight className="size-4" />
              </Button>
            ) : (
              <Button type="submit" className="h-12 rounded-full px-7 text-base" disabled={submitting || blocked || q.loading}>
                {submitting ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
                {submitting ? "Sending…" : "Send booking request"}
              </Button>
            )}
          </div>
          {step === STEPS.length - 1 && blocked && (
            <p className="mt-3 text-right text-sm text-destructive" role="alert">
              {q.error ?? "This vehicle is fully booked for these dates — go back and try other dates."}
            </p>
          )}
        </form>
      </div>

      {/* Desktop: sticky quotation sidebar */}
      <aside className="hidden lg:block" aria-label="Live quotation">
        <div className="sticky top-28 rounded-[1.75rem] border bg-card p-6 shadow-[0_24px_60px_-40px_rgb(32_42_38/0.5)]" data-lenis-prevent>
          <p className="mb-5 text-xs font-semibold tracking-[0.16em] text-primary uppercase">Your quotation</p>
          <QuotePanel vehicle={data.vehicle} q={q} />
        </div>
      </aside>

      {/* Mobile: bottom bar + sheet */}
      <div className="fixed inset-x-0 bottom-0 z-[45] border-t bg-background/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-md lg:hidden">
        <button
          type="button"
          onClick={() => setSheetOpen(true)}
          className="flex w-full items-center justify-between gap-3 rounded-2xl text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
          aria-haspopup="dialog"
        >
          <span className="min-w-0">
            <span className="block text-xs text-muted-foreground">Estimated total{quote ? ` · ${quote.chargeable_days} day${quote.chargeable_days === 1 ? "" : "s"}` : ""}</span>
            <span className="flex items-center gap-2" aria-live="polite">
              {q.loading && !quote ? (
                <span className="h-6 w-20 animate-pulse rounded bg-muted" />
              ) : quote && !q.error ? (
                <span className="font-display text-xl font-semibold tabular">{formatINR(quote.total_amount)}</span>
              ) : (
                <span className="text-sm text-muted-foreground">{q.error ? "Check your dates" : "—"}</span>
              )}
              {q.loading && quote && <Loader2 className="size-3.5 animate-spin text-muted-foreground" />}
            </span>
          </span>
          <span className="flex shrink-0 items-center gap-2">
            <AvailabilityPill q={q} />
            <span className="inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-medium">
              Details <ChevronUp className="size-3.5" />
            </span>
          </span>
        </button>
      </div>
      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent side="bottom" className="max-h-[85dvh] rounded-t-[1.75rem]">
          <SheetHeader className="px-5 pt-5 pb-0">
            <SheetTitle className="font-display text-xl">Your quotation</SheetTitle>
          </SheetHeader>
          <div className="overflow-y-auto px-5 pb-8" data-lenis-prevent>
            <QuotePanel vehicle={data.vehicle} q={q} />
          </div>
        </SheetContent>
      </Sheet>
      {/* keep the floating WhatsApp button clear of the quote bar on small screens */}
      <style>{`@media (max-width: 1023px){a[aria-label="Chat with us on WhatsApp"]{bottom:6.5rem}body{padding-bottom:5.5rem}}`}</style>
    </div>
  );
}
