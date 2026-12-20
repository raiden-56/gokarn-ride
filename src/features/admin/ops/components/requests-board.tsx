"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { ArrowUpRight, Bike, CalendarDays, CheckCircle2, MapPin, RefreshCw, Store, Truck, UserRound, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { BookingStatusBadge, VerificationBadge } from "@/components/shared/booking-status-badge";
import { QuoteBreakdown, type BreakdownItem } from "@/components/shared/quote-breakdown";
import { Money } from "@/components/shared/money";
import { formatDateTime, formatDays, formatRelative } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { BookingStatus, DeliveryDetails, PickupMode, VerificationStatus } from "@/types/db";
import { listAvailableUnits } from "../actions";
import type { RenderedTemplate, UnitOption } from "../types";
import { DeliveryDetailsBlock, TelLink, WhatsAppChatLink } from "./display";
import { AddNoteForm, AdjustQuoteDialog, ApproveDialog, MarkStatusButtons, ProposeAlternativeDialog, RejectDialog, RequoteDialog } from "./booking-tools";
import { WhatsAppComposer } from "./whatsapp-composer";

export interface RequestView {
  id: string;
  reference: string;
  status: BookingStatus;
  source: string;
  created_at: string;
  customer: { name: string; phone: string; email: string | null; verification: VerificationStatus | null; blocked: boolean; pastBookings: number };
  vehicle_id: string;
  vehicle_name: string;
  pickup_at: string;
  return_at: string;
  pickup_mode: PickupMode;
  return_mode: PickupMode;
  pickup_zone_id: string | null;
  return_zone_id: string | null;
  pickup_zone: string | null;
  return_zone: string | null;
  delivery_details: DeliveryDetails | null;
  collection_details: DeliveryDetails | null;
  riders: number;
  extras: { extra_id: string; quantity: number }[];
  extras_label: string;
  coupon_code: string | null;
  special_instructions: string;
  chargeable_days: number;
  total_amount: number;
  deposit_amount: number;
  advance_required: number;
  quote_version: number;
  quote_valid_until: string | null;
  alternative: { vehicle_name?: string | null; pickup?: string | null; return?: string | null; message?: string } | null;
  items: BreakdownItem[];
  freeUnits: UnitOption[];
  templates: RenderedTemplate[];
  notes: { id: string; body: string; author: string; created_at: string }[];
}

export function RequestsBoard({
  requests,
  holdHours,
  vehicles,
  zones,
  extras,
  cloudEnabled,
}: {
  requests: RequestView[];
  holdHours: number;
  vehicles: { id: string; name: string }[];
  zones: { id: string; name: string }[];
  extras: { id: string; name: string; max_quantity: number }[];
  cloudEnabled: boolean;
}) {
  const [openId, setOpenId] = useState<string | null>(null);
  const current = requests.find((r) => r.id === openId) ?? null;
  return (
    <>
      <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
        {requests.map((r) => (
          <RequestCard key={r.id} r={r} onOpen={() => setOpenId(r.id)} holdHours={holdHours} />
        ))}
      </div>
      <Sheet open={!!current} onOpenChange={(o) => !o && setOpenId(null)}>
        <SheetContent side="right" className="gap-0 overflow-y-auto p-0 data-[side=right]:w-full data-[side=right]:sm:max-w-xl" data-lenis-prevent>
          {current && <RequestDetail r={current} holdHours={holdHours} vehicles={vehicles} zones={zones} extras={extras} cloudEnabled={cloudEnabled} />}
        </SheetContent>
      </Sheet>
    </>
  );
}

function isFresh(r: RequestView) {
  return r.status === "new_request" || Date.now() - new Date(r.created_at).getTime() < 2 * 3_600_000;
}

function RequestCard({ r, onOpen, holdHours }: { r: RequestView; onOpen: () => void; holdHours: number }) {
  const fresh = isFresh(r);
  const free = r.freeUnits.length;
  return (
    <article className={cn("flex flex-col gap-3 rounded-xl border bg-card p-4 transition-colors", fresh && "border-coral/50 ring-1 ring-coral/20")}>
      <header className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            {fresh && <span className="rounded-full bg-coral px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-white uppercase">New</span>}
            <p className="truncate font-medium">{r.customer.name}</p>
          </div>
          <p className="text-xs text-muted-foreground">
            <span className="font-mono font-semibold text-foreground/70">{r.reference}</span> · {formatRelative(r.created_at)} · {r.source}
          </p>
        </div>
        <BookingStatusBadge status={r.status} />
      </header>
      <div className="space-y-1.5 text-sm">
        <p className="flex items-center gap-2">
          <Bike className="size-4 text-muted-foreground" /> <span className="font-medium">{r.vehicle_name}</span>
        </p>
        <p className="flex items-center gap-2 text-muted-foreground">
          <CalendarDays className="size-4" />
          <span className="tabular">
            {formatDateTime(r.pickup_at)} → {formatDateTime(r.return_at)}
          </span>
        </p>
        <p className="flex items-center gap-2 text-muted-foreground">
          {r.pickup_mode === "delivery" ? <Truck className="size-4" /> : <Store className="size-4" />}
          {r.pickup_mode === "delivery" ? `Delivery${r.delivery_details?.hotel_name ? ` · ${r.delivery_details.hotel_name}` : ""}` : "Shop pickup"}
          {r.return_mode === "delivery" ? " · collection" : ""}
        </p>
      </div>
      <div className="flex items-center justify-between gap-2 border-t pt-3">
        <div>
          <Money value={r.total_amount} className="font-display text-lg font-semibold" />
          <p className="text-[11px] text-muted-foreground">{formatDays(r.chargeable_days)}</p>
        </div>
        <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium", free > 0 ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200" : "bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-200")}>
          {free > 0 ? <CheckCircle2 className="size-3.5" /> : <XCircle className="size-3.5" />}
          {free > 0 ? `${free} free` : "Unavailable"}
        </span>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="outline" onClick={onOpen} className="flex-1">
          Review request
        </Button>
        {free > 0 && <ApproveDialog bookingId={r.id} vehicleId={r.vehicle_id} pickupAt={r.pickup_at} returnAt={r.return_at} initialUnits={r.freeUnits} holdHours={holdHours} triggerLabel="Approve" triggerClassName="flex-1" />}
      </div>
    </article>
  );
}

function AvailabilityCheck({ r }: { r: RequestView }) {
  const [units, setUnits] = useState(r.freeUnits);
  const [checkedAt, setCheckedAt] = useState<Date | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className={cn("rounded-xl border p-3", units.length > 0 ? "border-emerald-300/60 bg-emerald-50/50 dark:bg-emerald-950/20" : "border-red-300/60 bg-red-50/50 dark:bg-red-950/20")}>
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-medium">{units.length > 0 ? `${units.length} unit${units.length === 1 ? "" : "s"} free for these dates` : "No unit free for these dates"}</p>
        <Button
          size="xs"
          variant="ghost"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const res = await listAvailableUnits(r.vehicle_id, r.pickup_at, r.return_at, r.id);
              if (res.ok) {
                setUnits(res.data);
                setCheckedAt(new Date());
              } else toast.error(res.error);
            })
          }
        >
          <RefreshCw className={cn(pending && "animate-spin")} /> Recheck
        </Button>
      </div>
      {units.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-1.5">
          {units.map((u) => (
            <li key={u.id} className="rounded-md border bg-background px-2 py-0.5 font-mono text-xs">
              {u.registration_number}
              {u.nickname ? <span className="font-sans text-muted-foreground"> · {u.nickname}</span> : null}
            </li>
          ))}
        </ul>
      )}
      {units.length === 0 && <p className="mt-1 text-xs text-muted-foreground">Propose other dates or another vehicle, or reject the request.</p>}
      <p className="mt-1 text-[11px] text-muted-foreground">Live check against holds, reservations, rentals and maintenance{checkedAt ? ` · rechecked ${formatDateTime(checkedAt)}` : ""}.</p>
    </div>
  );
}

function RequestDetail({
  r,
  holdHours,
  vehicles,
  zones,
  extras,
  cloudEnabled,
}: {
  r: RequestView;
  holdHours: number;
  vehicles: { id: string; name: string }[];
  zones: { id: string; name: string }[];
  extras: { id: string; name: string; max_quantity: number }[];
  cloudEnabled: boolean;
}) {
  return (
    <div className="flex flex-col">
      <SheetHeader className="border-b p-5 pr-12">
        <div className="flex flex-wrap items-center gap-2">
          <SheetTitle className="font-display text-xl">{r.reference}</SheetTitle>
          <BookingStatusBadge status={r.status} />
        </div>
        <SheetDescription>
          Received {formatDateTime(r.created_at)} ({formatRelative(r.created_at)}) via {r.source}
        </SheetDescription>
        <div className="flex flex-wrap gap-2 pt-2">
          <ApproveDialog bookingId={r.id} vehicleId={r.vehicle_id} pickupAt={r.pickup_at} returnAt={r.return_at} initialUnits={r.freeUnits} holdHours={holdHours} />
          <RejectDialog bookingId={r.id} />
          <Link href={`/admin/bookings/${r.id}`} className={buttonVariants({ variant: "ghost", size: "sm" })}>
            Full page <ArrowUpRight />
          </Link>
        </div>
      </SheetHeader>

      <div className="space-y-6 p-5">
        <section className="space-y-2">
          <h3 className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
            <UserRound className="size-3.5" /> Customer
          </h3>
          <p className="font-medium">{r.customer.name}</p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
            <TelLink phone={r.customer.phone} />
            <WhatsAppChatLink phone={r.customer.phone} />
            {r.customer.email && <span className="text-xs text-muted-foreground">{r.customer.email}</span>}
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            {r.customer.verification && (
              <>
                ID <VerificationBadge status={r.customer.verification} />
              </>
            )}
            <span>{r.customer.pastBookings > 0 ? `${r.customer.pastBookings} earlier booking${r.customer.pastBookings === 1 ? "" : "s"}` : "First booking"}</span>
            {r.customer.blocked && <span className="font-medium text-destructive">Blocked customer</span>}
          </div>
        </section>

        <section className="space-y-3">
          <h3 className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
            <Bike className="size-3.5" /> Request
          </h3>
          <dl className="grid grid-cols-2 gap-3 text-sm">
            <div>
              <dt className="text-xs text-muted-foreground">Vehicle</dt>
              <dd className="font-medium">{r.vehicle_name}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Riders</dt>
              <dd>{r.riders}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Pickup</dt>
              <dd className="tabular">{formatDateTime(r.pickup_at)}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Return</dt>
              <dd className="tabular">{formatDateTime(r.return_at)}</dd>
            </div>
            <div className="col-span-2">
              <dt className="text-xs text-muted-foreground">Extras</dt>
              <dd>{r.extras_label || "None"}</dd>
            </div>
          </dl>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1 rounded-lg border p-3">
              <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                {r.pickup_mode === "delivery" ? <Truck className="size-3.5" /> : <Store className="size-3.5" />}
                {r.pickup_mode === "delivery" ? "Deliver to" : "Pickup at shop"}
              </p>
              {r.pickup_mode === "delivery" ? <DeliveryDetailsBlock details={r.delivery_details} zoneName={r.pickup_zone} /> : <p className="text-sm text-muted-foreground">Customer collects from the shop.</p>}
            </div>
            <div className="space-y-1 rounded-lg border p-3">
              <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <MapPin className="size-3.5" />
                {r.return_mode === "delivery" ? "Collect from" : "Return at shop"}
              </p>
              {r.return_mode === "delivery" ? (
                <DeliveryDetailsBlock details={r.collection_details ?? r.delivery_details} zoneName={r.return_zone} />
              ) : (
                <p className="text-sm text-muted-foreground">Customer returns to the shop.</p>
              )}
            </div>
          </div>
          {r.special_instructions && (
            <div className="rounded-lg bg-muted/60 px-3 py-2 text-sm">
              <p className="text-xs font-medium text-muted-foreground">Customer notes</p>
              <p className="whitespace-pre-line">{r.special_instructions}</p>
            </div>
          )}
          {r.alternative && (
            <div className="rounded-lg border border-gold/50 bg-gold/10 px-3 py-2 text-sm">
              <p className="text-xs font-medium">Alternative proposed</p>
              <p className="text-muted-foreground">{[r.alternative.vehicle_name, r.alternative.pickup && `from ${r.alternative.pickup}`, r.alternative.return && `to ${r.alternative.return}`].filter(Boolean).join(" · ")}</p>
              {r.alternative.message && <p>“{r.alternative.message}”</p>}
            </div>
          )}
        </section>

        <AvailabilityCheck r={r} />

        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-semibold text-muted-foreground">
              Quotation v{r.quote_version}
              {r.quote_valid_until ? ` · valid until ${formatDateTime(r.quote_valid_until)}` : ""}
            </h3>
            <div className="flex flex-wrap gap-2">
              <AdjustQuoteDialog bookingId={r.id} currentTotal={r.total_amount} />
              <RequoteDialog
                booking={{
                  id: r.id,
                  vehicle_id: r.vehicle_id,
                  pickup_at: r.pickup_at,
                  return_at: r.return_at,
                  pickup_mode: r.pickup_mode,
                  return_mode: r.return_mode,
                  pickup_zone_id: r.pickup_zone_id,
                  return_zone_id: r.return_zone_id,
                  extras: r.extras,
                  coupon_code: r.coupon_code,
                  riders: r.riders,
                }}
                vehicles={vehicles}
                zones={zones}
                extras={extras}
              />
            </div>
          </div>
          <div className="rounded-xl border p-4">
            <QuoteBreakdown items={r.items} chargeableDays={r.chargeable_days} total={r.total_amount} deposit={r.deposit_amount} advance={r.advance_required} compact />
          </div>
        </section>

        <section className="space-y-2">
          <h3 className="text-xs font-semibold text-muted-foreground">Next steps</h3>
          <div className="flex flex-wrap gap-2">
            <MarkStatusButtons bookingId={r.id} status={r.status} />
            <ProposeAlternativeDialog bookingId={r.id} vehicleId={r.vehicle_id} pickupAt={r.pickup_at} returnAt={r.return_at} vehicles={vehicles} />
          </div>
        </section>

        <section className="space-y-2">
          <h3 className="text-xs font-semibold text-muted-foreground">Send quotation on WhatsApp</h3>
          <WhatsAppComposer bookingId={r.id} phone={r.customer.phone} templates={r.templates} defaultKey="quotation_sent" cloudEnabled={cloudEnabled} compact />
        </section>

        <section className="space-y-2">
          <h3 className="text-xs font-semibold text-muted-foreground">Internal notes</h3>
          <AddNoteForm bookingId={r.id} />
          {r.notes.length > 0 && (
            <ul className="space-y-2 pt-1">
              {r.notes.map((n) => (
                <li key={n.id} className="text-sm">
                  <p className="whitespace-pre-line">{n.body}</p>
                  <p className="text-[11px] text-muted-foreground">
                    {n.author} · {formatDateTime(n.created_at)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
