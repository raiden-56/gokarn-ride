"use client";

import { AlertTriangle, CalendarX2, CheckCircle2, Clock, Info, Loader2, Tag } from "lucide-react";
import { QuoteBreakdown } from "@/components/shared/quote-breakdown";
import { SmartImage } from "@/components/shared/smart-image";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { QuoteResponse } from "@/features/booking/actions";
import { isOptimizable } from "@/features/fleet-public/lib";
import type { WizardVehicle } from "./wizard-model";

export interface QuoteState {
  data: QuoteResponse | null;
  error: string | null;
  loading: boolean;
  /** Set when the inputs can't be quoted yet (e.g. return before pickup). */
  idle: string | null;
}

export function AvailabilityPill({ q, className }: { q: QuoteState; className?: string }) {
  if (!q.data || q.error) return null;
  return q.data.available ? (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800 ring-1 ring-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-200 dark:ring-emerald-900", className)}>
      <CheckCircle2 className="size-3.5" /> {q.data.availableUnits} available
    </span>
  ) : (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700 ring-1 ring-red-200 dark:bg-red-950/40 dark:text-red-200 dark:ring-red-900", className)}>
      <CalendarX2 className="size-3.5" /> Fully booked
    </span>
  );
}

/** Live quotation: vehicle, availability, itemised breakdown, deposit and advance. */
export function QuotePanel({ vehicle, q, className }: { vehicle: WizardVehicle; q: QuoteState; className?: string }) {
  const quote = q.data?.quote;
  return (
    <div className={cn("space-y-5", className)}>
      <div className="flex items-center gap-3.5">
        <div className="relative size-16 shrink-0 overflow-hidden rounded-2xl bg-muted">
          <SmartImage src={vehicle.image} alt={vehicle.imageAlt} label={vehicle.name} fill unoptimized={!isOptimizable(vehicle.image)} sizes="64px" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-xs text-muted-foreground">{vehicle.brand}</p>
          <p className="truncate font-display text-lg leading-tight font-medium">{vehicle.name}</p>
        </div>
        {q.loading ? <Loader2 className="size-4 animate-spin text-muted-foreground" aria-label="Updating quote" /> : <AvailabilityPill q={q} />}
      </div>

      <div aria-live="polite" aria-busy={q.loading} className="space-y-4">
        {q.idle ? (
          <p className="flex items-start gap-2 rounded-xl bg-muted px-3.5 py-3 text-sm text-muted-foreground">
            <Info className="mt-0.5 size-4 shrink-0" /> {q.idle}
          </p>
        ) : q.error ? (
          <p className="flex items-start gap-2 rounded-xl bg-destructive/10 px-3.5 py-3 text-sm text-destructive">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" /> {q.error}
          </p>
        ) : !quote ? (
          <QuoteSkeleton />
        ) : (
          <>
            {q.data && !q.data.available && (
              <p className="flex items-start gap-2 rounded-xl bg-destructive/10 px-3.5 py-3 text-sm font-medium text-destructive">
                <CalendarX2 className="mt-0.5 size-4 shrink-0" /> Fully booked for these dates — try other dates.
              </p>
            )}
            <div className={cn("transition-opacity", q.loading && "opacity-50")}>
              <QuoteBreakdown
                items={quote.items}
                chargeableDays={quote.chargeable_days}
                total={quote.total_amount}
                deposit={quote.deposit_amount}
                advance={quote.advance_required}
                notes={quote.notes}
                compact
              />
            </div>
            {quote.coupon_applied && (
              <p className="flex items-center gap-2 text-sm font-medium text-primary">
                <Tag className="size-4" /> Promo {quote.coupon_applied} applied
              </p>
            )}
            {quote.coupon_error && (
              <p className="flex items-start gap-2 text-sm text-coral">
                <Tag className="mt-0.5 size-4 shrink-0" /> {quote.coupon_error}
              </p>
            )}
            <p className="flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
              <Clock className="mt-0.5 size-3.5 shrink-0" />
              <span>
                Quote valid until {formatDateTime(quote.valid_until)}. Nothing is charged now — our team confirms availability first, then you pay the
                advance by UPI.
              </span>
            </p>
          </>
        )}
      </div>
    </div>
  );
}

export function QuoteSkeleton() {
  return (
    <div className="space-y-3" aria-hidden>
      <div className="flex justify-between">
        <Skeleton className="h-4 w-28" />
        <Skeleton className="h-4 w-16" />
      </div>
      <div className="space-y-2 border-l-2 border-muted pl-3">
        <Skeleton className="h-3.5 w-full" />
        <Skeleton className="h-3.5 w-5/6" />
      </div>
      <Skeleton className="h-3.5 w-2/3" />
      <div className="flex justify-between border-t border-dashed pt-3">
        <Skeleton className="h-5 w-24" />
        <Skeleton className="h-6 w-20" />
      </div>
      <Skeleton className="h-3.5 w-1/2" />
    </div>
  );
}
