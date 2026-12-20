"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, CheckCircle2, Loader2, Minus, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Panel } from "@/components/admin/page-header";
import { QuoteBreakdown } from "@/components/shared/quote-breakdown";
import { createManualBooking } from "@/features/admin/booking-actions";
import { formatINR } from "@/lib/format";
import { addDaysToKey } from "@/lib/time";
import { cn } from "@/lib/utils";
import type { PickupMode } from "@/types/db";
import { previewManualQuote, type ManualQuotePreview } from "../actions";
import { Field, OpsSelect } from "./kit";

interface Props {
  vehicles: { id: string; name: string; is_published: boolean }[];
  zones: { id: string; name: string; delivery_fee: number; collection_fee: number }[];
  extras: { id: string; name: string; price: number; per_day: boolean; max_quantity: number }[];
  slots: string[];
  today: string;
  holdHours: number;
}

const SOURCES = [
  { value: "phone", label: "Phone call" },
  { value: "whatsapp", label: "WhatsApp" },
  { value: "walk_in", label: "Walk-in" },
  { value: "admin", label: "Other / admin" },
];

export function ManualBookingForm({ vehicles, zones, extras, slots, today, holdHours }: Props) {
  const router = useRouter();
  const [f, setF] = useState({
    fullName: "",
    phone: "",
    email: "",
    source: "phone",
    vehicleId: vehicles[0]?.id ?? "",
    pickupDate: today,
    pickupTime: "10:00",
    returnDate: addDaysToKey(today, 1),
    returnTime: "10:00",
    pickupMode: "shop" as PickupMode,
    returnMode: "shop" as PickupMode,
    pickupZoneId: "",
    returnZoneId: "",
    hotelName: "",
    address: "",
    mapsLink: "",
    contactPhone: "",
    deliveryInstructions: "",
    slot: "",
    riders: "1",
    specialInstructions: "",
    couponCode: "",
    adjustDirection: "discount" as "discount" | "surcharge",
    adjustment: "",
    adjustmentReason: "",
    approveNow: false,
    unitId: "",
  });
  const [qty, setQty] = useState<Record<string, number>>({});
  const [preview, setPreview] = useState<ManualQuotePreview | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [previewing, startPreview] = useTransition();
  const [submitting, startSubmit] = useTransition();
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));

  const adjustmentValue = (Number(f.adjustment) || 0) * (f.adjustDirection === "discount" ? -1 : 1);
  const quoteInput = useMemo(
    () => ({
      vehicleId: f.vehicleId,
      pickupDate: f.pickupDate,
      pickupTime: f.pickupTime,
      returnDate: f.returnDate,
      returnTime: f.returnTime,
      pickupMode: f.pickupMode,
      returnMode: f.returnMode,
      pickupZoneId: f.pickupMode === "delivery" ? f.pickupZoneId || null : null,
      returnZoneId: f.returnMode === "delivery" ? f.returnZoneId || null : null,
      extras: Object.entries(qty)
        .filter(([, q]) => q > 0)
        .map(([extraId, quantity]) => ({ extraId, quantity })),
      couponCode: f.couponCode.trim() || null,
    }),
    [f.vehicleId, f.pickupDate, f.pickupTime, f.returnDate, f.returnTime, f.pickupMode, f.returnMode, f.pickupZoneId, f.returnZoneId, f.couponCode, qty],
  );

  useEffect(() => {
    if (!quoteInput.vehicleId) return;
    const t = setTimeout(() => {
      startPreview(async () => {
        const res = await previewManualQuote({ ...quoteInput, adjustment: adjustmentValue });
        if (res.ok) {
          setPreview(res.data);
          setPreviewError(null);
          if (f.unitId && !res.data.units.some((u) => u.id === f.unitId)) set("unitId", "");
        } else {
          setPreview(null);
          setPreviewError(res.error);
        }
      });
    }, 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quoteInput, adjustmentValue]);

  const needsDetails = f.pickupMode === "delivery" || f.returnMode === "delivery";
  const zoneOptions = zones.map((z) => ({ value: z.id, label: `${z.name} · ${formatINR(z.delivery_fee)}` }));
  const modeOptions = [
    { value: "shop", label: "At the shop" },
    { value: "delivery", label: "Delivery to stay" },
  ];

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (adjustmentValue !== 0 && f.adjustmentReason.trim().length < 3) return toast.error("Give a reason for the price adjustment.");
    if (f.pickupMode === "delivery" && !f.pickupZoneId) return toast.error("Choose the delivery zone.");
    if (f.returnMode === "delivery" && !f.returnZoneId) return toast.error("Choose the collection zone.");
    startSubmit(async () => {
      const res = await createManualBooking({
        ...quoteInput,
        fullName: f.fullName,
        phone: f.phone,
        email: f.email,
        source: f.source,
        riders: Number(f.riders),
        specialInstructions: f.specialInstructions,
        hotelName: needsDetails ? f.hotelName : "",
        address: needsDetails ? f.address : "",
        mapsLink: needsDetails ? f.mapsLink : "",
        contactPhone: needsDetails ? f.contactPhone : "",
        deliveryInstructions: needsDetails ? f.deliveryInstructions : "",
        slot: needsDetails ? f.slot : "",
        adjustment: adjustmentValue,
        adjustmentReason: f.adjustmentReason.trim(),
        approveNow: f.approveNow,
        unitId: f.approveNow ? f.unitId : "",
      });
      if (res.ok) {
        toast.success(`Booking ${res.data.reference} created${f.approveNow ? " and approved" : ""}.`);
        router.push(`/admin/bookings/${res.data.id}`);
      } else toast.error(res.error);
    });
  }

  const unavailable = preview !== null && preview.availableUnits === 0;

  return (
    <form onSubmit={submit} className="grid gap-6 lg:grid-cols-3">
      <div className="min-w-0 space-y-6 lg:col-span-2">
        <Panel title="Customer">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Full name">
              <Input value={f.fullName} onChange={(e) => set("fullName", e.target.value)} required minLength={2} autoComplete="off" />
            </Field>
            <Field label="Mobile number" hint="10-digit Indian number or with country code">
              <Input value={f.phone} onChange={(e) => set("phone", e.target.value)} required inputMode="tel" autoComplete="off" />
            </Field>
            <Field label="Email (optional)">
              <Input type="email" value={f.email} onChange={(e) => set("email", e.target.value)} autoComplete="off" />
            </Field>
            <Field label="Booking came from">
              <OpsSelect value={f.source} onValueChange={(v) => set("source", v)} options={SOURCES} />
            </Field>
          </div>
        </Panel>

        <Panel title="Rental">
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Vehicle" className="sm:col-span-2">
                <OpsSelect value={f.vehicleId} onValueChange={(v) => set("vehicleId", v)} options={vehicles.map((v) => ({ value: v.id, label: `${v.name}${v.is_published ? "" : " (unpublished)"}` }))} />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Pickup date">
                  <Input type="date" value={f.pickupDate} onChange={(e) => set("pickupDate", e.target.value)} required />
                </Field>
                <Field label="Time">
                  <Input type="time" value={f.pickupTime} onChange={(e) => set("pickupTime", e.target.value)} required />
                </Field>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Return date">
                  <Input type="date" value={f.returnDate} min={f.pickupDate} onChange={(e) => set("returnDate", e.target.value)} required />
                </Field>
                <Field label="Time">
                  <Input type="time" value={f.returnTime} onChange={(e) => set("returnTime", e.target.value)} required />
                </Field>
              </div>
              <Field label="Pickup">
                <OpsSelect value={f.pickupMode} onValueChange={(v) => set("pickupMode", v as PickupMode)} options={modeOptions} />
              </Field>
              <Field label="Return">
                <OpsSelect value={f.returnMode} onValueChange={(v) => set("returnMode", v as PickupMode)} options={modeOptions} />
              </Field>
              {f.pickupMode === "delivery" && (
                <Field label="Delivery zone">
                  <OpsSelect value={f.pickupZoneId} onValueChange={(v) => set("pickupZoneId", v)} options={zoneOptions} placeholder="Choose zone" />
                </Field>
              )}
              {f.returnMode === "delivery" && (
                <Field label="Collection zone">
                  <OpsSelect value={f.returnZoneId} onValueChange={(v) => set("returnZoneId", v)} options={zoneOptions} placeholder="Choose zone" />
                </Field>
              )}
            </div>

            {needsDetails && (
              <div className="grid gap-3 rounded-xl border bg-muted/30 p-3 sm:grid-cols-2">
                <Field label="Hotel / stay name">
                  <Input value={f.hotelName} onChange={(e) => set("hotelName", e.target.value)} />
                </Field>
                <Field label="Contact at the stay">
                  <Input value={f.contactPhone} onChange={(e) => set("contactPhone", e.target.value)} inputMode="tel" placeholder="Defaults to customer mobile" />
                </Field>
                <Field label="Address" className="sm:col-span-2">
                  <Input value={f.address} onChange={(e) => set("address", e.target.value)} />
                </Field>
                <Field label="Google Maps link">
                  <Input value={f.mapsLink} onChange={(e) => set("mapsLink", e.target.value)} placeholder="https://maps.app.goo.gl/…" />
                </Field>
                <Field label="Time slot">
                  {slots.length > 0 ? (
                    <OpsSelect value={f.slot} onValueChange={(v) => set("slot", v)} options={slots.map((s) => ({ value: s, label: s }))} placeholder="Any time" />
                  ) : (
                    <Input value={f.slot} onChange={(e) => set("slot", e.target.value)} placeholder="e.g. 9–10 am" />
                  )}
                </Field>
                <Field label="Delivery instructions" className="sm:col-span-2">
                  <Input value={f.deliveryInstructions} onChange={(e) => set("deliveryInstructions", e.target.value)} />
                </Field>
              </div>
            )}

            {extras.length > 0 && (
              <div>
                <p className="mb-2 text-xs font-medium text-foreground/80">Extras</p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {extras.map((e) => {
                    const q = qty[e.id] ?? 0;
                    return (
                      <div key={e.id} className={cn("flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-sm", q > 0 && "border-primary/40 bg-primary/5")}>
                        <div className="min-w-0">
                          <p className="truncate">{e.name}</p>
                          <p className="text-xs text-muted-foreground">
                            {formatINR(e.price)}
                            {e.per_day ? " / day" : ""}
                          </p>
                        </div>
                        <div className="flex items-center gap-1">
                          <Button type="button" variant="outline" size="icon-xs" aria-label={`Fewer ${e.name}`} disabled={q <= 0} onClick={() => setQty((x) => ({ ...x, [e.id]: Math.max(0, q - 1) }))}>
                            <Minus />
                          </Button>
                          <span className="w-6 text-center tabular">{q}</span>
                          <Button type="button" variant="outline" size="icon-xs" aria-label={`More ${e.name}`} disabled={q >= e.max_quantity} onClick={() => setQty((x) => ({ ...x, [e.id]: Math.min(e.max_quantity, q + 1) }))}>
                            <Plus />
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Riders">
                <OpsSelect value={f.riders} onValueChange={(v) => set("riders", v)} options={["1", "2", "3"].map((n) => ({ value: n, label: n }))} />
              </Field>
              <Field label="Coupon code">
                <Input value={f.couponCode} onChange={(e) => set("couponCode", e.target.value.toUpperCase())} />
              </Field>
            </div>
            <Field label="Notes from the customer">
              <Textarea rows={2} value={f.specialInstructions} onChange={(e) => set("specialInstructions", e.target.value)} />
            </Field>
          </div>
        </Panel>

        <Panel title="Price adjustment (optional)" description="A manual discount or surcharge on top of the engine's quotation. Recorded with your reason.">
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Type">
              <OpsSelect
                value={f.adjustDirection}
                onValueChange={(v) => set("adjustDirection", v as "discount" | "surcharge")}
                options={[
                  { value: "discount", label: "− Discount" },
                  { value: "surcharge", label: "+ Surcharge" },
                ]}
              />
            </Field>
            <Field label="Amount (₹)">
              <Input type="number" min={0} value={f.adjustment} onChange={(e) => set("adjustment", e.target.value)} />
            </Field>
            <Field label={adjustmentValue !== 0 ? "Reason (required)" : "Reason"}>
              <Input value={f.adjustmentReason} onChange={(e) => set("adjustmentReason", e.target.value)} required={adjustmentValue !== 0} />
            </Field>
          </div>
        </Panel>
      </div>

      {/* ---------------------------------------------------- live quote */}
      <div className="min-w-0 space-y-4 lg:sticky lg:top-20 lg:self-start">
        <Panel title="Live quotation" actions={previewing ? <Loader2 className="size-4 animate-spin text-muted-foreground" /> : undefined}>
          {previewError ? (
            <p className="flex items-start gap-2 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" /> {previewError}
            </p>
          ) : !preview ? (
            <p className="py-6 text-center text-sm text-muted-foreground">Choose a vehicle and dates to see the price.</p>
          ) : (
            <div className={cn("space-y-4 transition-opacity", previewing && "opacity-60")}>
              <p className={cn("flex items-center gap-2 rounded-lg px-3 py-2 text-sm", unavailable ? "bg-destructive/10 text-destructive" : "bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200")}>
                {unavailable ? <AlertTriangle className="size-4" /> : <CheckCircle2 className="size-4" />}
                {unavailable ? "No unit free for these dates" : `${preview.availableUnits} unit${preview.availableUnits === 1 ? "" : "s"} free`}
              </p>
              <QuoteBreakdown
                items={[
                  ...preview.quote.items,
                  ...(preview.adjustment !== 0 ? [{ kind: "adjustment", label: `Adjustment${f.adjustmentReason ? ` · ${f.adjustmentReason}` : ""}`, amount: preview.adjustment }] : []),
                ]}
                chargeableDays={preview.quote.chargeable_days}
                total={preview.adjustedTotal}
                deposit={preview.quote.deposit_amount}
                advance={preview.adjustedAdvance}
                notes={preview.quote.notes}
                compact
              />
              {preview.quote.coupon_error && <p className="text-xs text-destructive">Coupon: {preview.quote.coupon_error}</p>}
            </div>
          )}
        </Panel>

        <Panel>
          <div className="space-y-3">
            <label className={cn("flex items-start gap-2 text-sm", unavailable && "opacity-50")}>
              <Checkbox checked={f.approveNow} disabled={unavailable} onCheckedChange={(c) => set("approveNow", c === true)} className="mt-0.5" />
              <span>
                <span className="font-medium">Approve now</span> — hold a scooter for {holdHours} h while the advance is paid.
              </span>
            </label>
            {f.approveNow && preview && (
              <Field label="Unit">
                <OpsSelect
                  value={f.unitId || "auto"}
                  onValueChange={(v) => set("unitId", v === "auto" ? "" : v)}
                  options={[{ value: "auto", label: "Pick automatically" }, ...preview.units.map((u) => ({ value: u.id, label: `${u.registration_number}${u.nickname ? ` · ${u.nickname}` : ""}` }))]}
                />
              </Field>
            )}
            <Button type="submit" size="lg" className="w-full" disabled={submitting || !preview || !!previewError}>
              {submitting && <Loader2 className="size-4 animate-spin" />}
              {f.approveNow ? "Create & approve booking" : "Create booking"}
            </Button>
            <p className="text-xs text-muted-foreground">The price is computed on the server with the live pricing rules (drafts included for admins, lead time skipped).</p>
          </div>
        </Panel>
      </div>
    </form>
  );
}
