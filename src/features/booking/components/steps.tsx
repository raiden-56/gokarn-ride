"use client";

import Link from "next/link";
import { useId } from "react";
import { Bike, CalendarDays, Clock, ExternalLink, Hotel, MapPin, Minus, Pencil, Plus, Store, Tag, Truck, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { formatDateKey, formatINR } from "@/lib/format";
import { addDaysToKey, daysBetweenKeys } from "@/lib/time";
import { cn } from "@/lib/utils";
import { NativeInput, NativeSelect } from "@/features/fleet-public/fields";
import { TIME_OPTIONS, timeLabel } from "@/features/fleet-public/lib";
import { ChoiceCard, Field, areaControl, fieldAria, textControl } from "./field";
import {
  collectionReusesDelivery, effectiveReturnZone, returnMode,
  type DetailsDraft, type Errors, type WizardData, type WizardState,
} from "./wizard-model";

export interface StepProps {
  s: WizardState;
  update: (patch: Partial<WizardState>) => void;
  errors: Errors;
  data: WizardData;
}

function StepTitle({ title, description }: { title: string; description?: React.ReactNode }) {
  return (
    <div className="mb-7">
      <h2 className="font-display text-2xl font-medium sm:text-3xl">{title}</h2>
      {description && <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{description}</p>}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Step 1 — dates & times                                              */
/* ------------------------------------------------------------------ */

export function DatesStep({ s, update, errors, data }: StepProps) {
  const id = useId();
  const nights = s.pickupDate && s.returnDate ? daysBetweenKeys(s.pickupDate, s.returnDate) : 0;
  const setPickupDate = (v: string) => update({ pickupDate: v, ...(s.returnDate <= v ? { returnDate: addDaysToKey(v, 1) } : {}) });
  const quick = [1, 2, 3, 7];

  return (
    <div>
      <StepTitle title="When do you need it?" description="All times are Gokarna local time (IST). Pick a time within our opening hours." />
      <div className="grid gap-5 sm:grid-cols-2">
        <fieldset className="rounded-2xl border bg-card p-4 sm:p-5">
          <legend className="sr-only">Pickup</legend>
          <p className="mb-4 flex items-center gap-2 text-sm font-semibold">
            <CalendarDays className="size-4 text-primary" /> Pickup
          </p>
          <div className="grid grid-cols-[1.25fr_1fr] gap-3">
            <Field id={`${id}-pd`} label="Date" error={errors.pickupDate}>
              <NativeInput type="date" min={data.today} value={s.pickupDate} onChange={(e) => setPickupDate(e.target.value)} {...fieldAria(`${id}-pd`, errors.pickupDate)} />
            </Field>
            <Field id={`${id}-pt`} label="Time" error={errors.pickupTime}>
              <NativeSelect value={s.pickupTime} onChange={(e) => update({ pickupTime: e.target.value })} {...fieldAria(`${id}-pt`, errors.pickupTime)}>
                {TIME_OPTIONS.map((t) => (
                  <option key={t} value={t}>
                    {timeLabel(t)}
                  </option>
                ))}
              </NativeSelect>
            </Field>
          </div>
        </fieldset>
        <fieldset className="rounded-2xl border bg-card p-4 sm:p-5">
          <legend className="sr-only">Return</legend>
          <p className="mb-4 flex items-center gap-2 text-sm font-semibold">
            <Clock className="size-4 text-primary" /> Return
          </p>
          <div className="grid grid-cols-[1.25fr_1fr] gap-3">
            <Field id={`${id}-rd`} label="Date" error={errors.returnDate}>
              <NativeInput type="date" min={s.pickupDate || data.today} value={s.returnDate} onChange={(e) => update({ returnDate: e.target.value })} {...fieldAria(`${id}-rd`, errors.returnDate)} />
            </Field>
            <Field id={`${id}-rt`} label="Time" error={errors.returnTime}>
              <NativeSelect value={s.returnTime} onChange={(e) => update({ returnTime: e.target.value })} {...fieldAria(`${id}-rt`, errors.returnTime)}>
                {TIME_OPTIONS.map((t) => (
                  <option key={t} value={t}>
                    {timeLabel(t)}
                  </option>
                ))}
              </NativeSelect>
            </Field>
          </div>
        </fieldset>
      </div>
      <div className="mt-5 flex flex-wrap items-center gap-2">
        <span className="mr-1 text-xs font-medium text-muted-foreground">Quick pick:</span>
        {quick.map((d) => (
          <button
            key={d}
            type="button"
            onClick={() => update({ returnDate: addDaysToKey(s.pickupDate || data.today, d), returnTime: s.pickupTime })}
            className={cn(
              "rounded-full border px-3.5 py-1.5 text-sm transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/40",
              nights === d && s.returnTime === s.pickupTime ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:border-foreground/25",
            )}
          >
            {d === 7 ? "1 week" : `${d} day${d === 1 ? "" : "s"}`}
          </button>
        ))}
      </div>
      {data.settings.openingHours && (
        <p className="mt-5 text-xs text-muted-foreground">
          Shop hours: <span className="font-medium text-foreground">{data.settings.openingHours}</span>
        </p>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Step 2 — pickup & return                                            */
/* ------------------------------------------------------------------ */

function DetailsForm({
  prefix,
  value,
  onChange,
  errors,
  slots,
  slotLabel,
}: {
  prefix: "delivery" | "collection";
  value: DetailsDraft;
  onChange: (d: DetailsDraft) => void;
  errors: Errors;
  slots: string[];
  slotLabel: string;
}) {
  const id = useId();
  const set = (patch: Partial<DetailsDraft>) => onChange({ ...value, ...patch });
  const err = (k: keyof DetailsDraft) => errors[`${prefix}.${k}`];
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field id={`${id}-hotel`} label="Hotel / stay name" error={err("hotelName")} className="sm:col-span-2">
        <input className={textControl} autoComplete="organization" value={value.hotelName} onChange={(e) => set({ hotelName: e.target.value })} placeholder="e.g. Namaste Café cottages" {...fieldAria(`${id}-hotel`, err("hotelName"))} />
      </Field>
      <Field id={`${id}-addr`} label="Complete address" error={err("address")} className="sm:col-span-2">
        <textarea className={areaControl} autoComplete="street-address" rows={2} value={value.address} onChange={(e) => set({ address: e.target.value })} placeholder="Room / cottage, road, landmark" {...fieldAria(`${id}-addr`, err("address"))} />
      </Field>
      <Field id={`${id}-map`} label="Google Maps link" optional error={err("mapsLink")} hint="Helps our rider find you faster.">
        <input className={textControl} type="url" inputMode="url" value={value.mapsLink} onChange={(e) => set({ mapsLink: e.target.value })} placeholder="https://maps.app.goo.gl/…" {...fieldAria(`${id}-map`, err("mapsLink"), true)} />
      </Field>
      <Field id={`${id}-phone`} label="Contact number at the stay" error={err("contactPhone")}>
        <input className={textControl} type="tel" inputMode="tel" autoComplete="tel" value={value.contactPhone} onChange={(e) => set({ contactPhone: e.target.value })} placeholder="+91 98xxx xxxxx" {...fieldAria(`${id}-phone`, err("contactPhone"))} />
      </Field>
      {slots.length > 0 && (
        <Field id={`${id}-slot`} label={slotLabel} optional error={err("slot")}>
          <NativeSelect value={value.slot} onChange={(e) => set({ slot: e.target.value })} {...fieldAria(`${id}-slot`, err("slot"))}>
            <option value="">No preference</option>
            {slots.map((sl) => (
              <option key={sl} value={sl}>
                {slotText(sl)}
              </option>
            ))}
          </NativeSelect>
        </Field>
      )}
      <Field id={`${id}-instr`} label="Instructions for our rider" optional className={slots.length > 0 ? "" : "sm:col-span-2"}>
        <input className={textControl} value={value.instructions} onChange={(e) => set({ instructions: e.target.value })} placeholder="Gate code, call on arrival…" {...fieldAria(`${id}-instr`)} />
      </Field>
    </div>
  );
}

export function slotText(slot: string) {
  const m = slot.match(/^(\d{2}:\d{2})\s*-\s*(\d{2}:\d{2})$/);
  return m ? `${timeLabel(m[1])} – ${timeLabel(m[2])}` : slot;
}

function ZonePicker({ zones, value, onChange, error, name, kind }: { zones: WizardData["zones"]; value: string; onChange: (id: string) => void; error?: string; name: string; kind: "delivery" | "collection" }) {
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-medium">{kind === "delivery" ? "Delivery area" : "Collection area"}</legend>
      <div className="grid gap-2.5 sm:grid-cols-2">
        {zones.map((z) => {
          const fee = kind === "delivery" ? z.delivery_fee : z.collection_fee;
          return (
            <ChoiceCard
              key={z.id}
              name={name}
              value={z.id}
              checked={value === z.id}
              onSelect={() => onChange(z.id)}
              title={z.name}
              description={
                <>
                  <span className="font-medium text-foreground tabular">{Number(fee) > 0 ? formatINR(fee) : "Free"}</span>
                  {z.approx_distance_km != null && <> · ~{z.approx_distance_km} km</>}
                  {z.description && <span className="mt-1 block text-xs">{z.description}</span>}
                  {z.min_rental_hours ? <span className="mt-1 block text-xs">Minimum rental {z.min_rental_hours} h</span> : null}
                </>
              }
            />
          );
        })}
      </div>
      {error && (
        <p className="mt-2 text-xs font-medium text-destructive" role="alert">
          {error}
        </p>
      )}
    </fieldset>
  );
}

export function PickupStep({ s, update, errors, data }: StepProps) {
  const id = useId();
  const { settings, zones } = data;
  const canDeliver = settings.deliveryEnabled && zones.length > 0;
  const rMode = returnMode(s);
  const reuse = collectionReusesDelivery(s);

  return (
    <div className="space-y-10">
      <section aria-labelledby={`${id}-p`}>
        <StepTitle title="How would you like to get it?" />
        <h3 id={`${id}-p`} className="sr-only">
          Pickup method
        </h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <ChoiceCard
            name={`${id}-pickup`}
            value="shop"
            checked={s.pickupMode === "shop"}
            onSelect={() => update({ pickupMode: "shop" })}
            icon={<Store className="size-5" />}
            title="Collect from our shop"
            description="Free · we'll walk you through the scooter"
          />
          <ChoiceCard
            name={`${id}-pickup`}
            value="delivery"
            checked={s.pickupMode === "delivery"}
            onSelect={() => update({ pickupMode: "delivery" })}
            disabled={!canDeliver}
            icon={<Truck className="size-5" />}
            title="Deliver to my hotel / stay"
            description={canDeliver ? "Fee depends on your area" : "Delivery isn't available right now"}
          />
        </div>

        {s.pickupMode === "shop" ? (
          <div className="mt-5 rounded-2xl border border-dashed bg-card/60 p-5 text-sm">
            <p className="flex items-start gap-2.5">
              <MapPin className="mt-0.5 size-4 shrink-0 text-primary" />
              <span>
                <span className="font-medium">{settings.businessName}</span>
                {settings.shopAddress && <span className="block text-muted-foreground">{settings.shopAddress}</span>}
              </span>
            </p>
            {settings.openingHours && (
              <p className="mt-3 flex items-center gap-2.5 text-muted-foreground">
                <Clock className="size-4 shrink-0 text-primary" /> {settings.openingHours}
              </p>
            )}
            {settings.shopMapUrl && (
              <a href={settings.shopMapUrl} target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-1.5 font-medium text-primary underline-offset-4 hover:underline">
                Open in Google Maps <ExternalLink className="size-3.5" />
              </a>
            )}
          </div>
        ) : (
          <div className="mt-6 space-y-6">
            <ZonePicker zones={zones} value={s.pickupZoneId} onChange={(z) => update({ pickupZoneId: z })} error={errors.pickupZoneId} name={`${id}-dz`} kind="delivery" />
            {settings.deliveryMinHours > 0 && (
              <p className="text-xs text-muted-foreground">Delivery is available for rentals of {settings.deliveryMinHours} hours or more.</p>
            )}
            <DetailsForm prefix="delivery" value={s.delivery} onChange={(d) => update({ delivery: d })} errors={errors} slots={settings.deliverySlots} slotLabel="Preferred delivery slot" />
          </div>
        )}
      </section>

      <section aria-labelledby={`${id}-r`} className="border-t pt-8">
        <h3 id={`${id}-r`} className="mb-4 font-display text-xl font-medium">
          And the return?
        </h3>
        <div className="grid gap-3 md:grid-cols-3 lg:grid-cols-1 2xl:grid-cols-3">
          <ChoiceCard
            name={`${id}-return`}
            value="same"
            checked={s.returnChoice === "same"}
            onSelect={() => update({ returnChoice: "same" })}
            icon={<Bike className="size-5" />}
            title="Same as pickup"
            description={s.pickupMode === "delivery" ? "We collect from the same stay" : "Bring it back to the shop"}
          />
          <ChoiceCard
            name={`${id}-return`}
            value="shop"
            checked={s.returnChoice === "shop"}
            onSelect={() => update({ returnChoice: "shop" })}
            icon={<Store className="size-5" />}
            title="Return at the shop"
          />
          <ChoiceCard
            name={`${id}-return`}
            value="collection"
            checked={s.returnChoice === "collection"}
            onSelect={() => update({ returnChoice: "collection" })}
            disabled={!canDeliver}
            icon={<Hotel className="size-5" />}
            title="Collect from a stay"
            description={canDeliver ? "Fee depends on area" : "Not available"}
          />
        </div>

        {rMode === "delivery" && (
          <div className="mt-6 space-y-6">
            {s.pickupMode === "delivery" && s.returnChoice === "collection" && (
              <label className="flex cursor-pointer items-center gap-3 text-sm">
                <Checkbox checked={s.collectionSameAsDelivery} onCheckedChange={(c) => update({ collectionSameAsDelivery: Boolean(c) })} />
                Collection from the same place as delivery
              </label>
            )}
            {reuse ? (
              <p className="rounded-2xl bg-muted px-4 py-3 text-sm text-muted-foreground">
                We&apos;ll collect the vehicle from {s.delivery.hotelName || "your delivery address"}
                {effectiveReturnZone(s) ? ` (${zones.find((z) => z.id === effectiveReturnZone(s))?.name ?? "same area"})` : ""}.
              </p>
            ) : (
              <>
                <ZonePicker zones={zones} value={s.returnZoneId} onChange={(z) => update({ returnZoneId: z })} error={errors.returnZoneId} name={`${id}-cz`} kind="collection" />
                <DetailsForm prefix="collection" value={s.collection} onChange={(d) => update({ collection: d })} errors={errors} slots={settings.collectionSlots} slotLabel="Preferred collection slot" />
              </>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Step 3 — extras & promo                                             */
/* ------------------------------------------------------------------ */

export function ExtrasStep({ s, update, data, couponError, couponApplied }: StepProps & { couponError?: string | null; couponApplied?: string | null }) {
  const id = useId();
  const setQty = (extraId: string, q: number) => update({ extras: { ...s.extras, [extraId]: q } });
  const apply = () => update({ couponCode: s.couponInput.trim().toUpperCase() || null });

  return (
    <div className="space-y-10">
      <section>
        <StepTitle title="Anything extra?" description="Optional add-ons. The quote updates as you go." />
        {data.extras.length === 0 ? (
          <p className="rounded-2xl border border-dashed p-5 text-sm text-muted-foreground">No add-ons are offered at the moment.</p>
        ) : (
          <ul className="space-y-3">
            {data.extras.map((x) => {
              const q = s.extras[x.id] ?? 0;
              const max = Math.min(x.max_quantity, 5);
              return (
                <li key={x.id} className={cn("flex items-center gap-4 rounded-2xl border bg-card p-4 transition-colors sm:p-5", q > 0 && "border-primary/50 bg-primary/5")}>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{x.name}</p>
                    {x.description && <p className="mt-0.5 text-sm text-muted-foreground">{x.description}</p>}
                    <p className="mt-1.5 text-sm font-medium tabular">
                      {formatINR(x.price)}
                      <span className="font-normal text-muted-foreground"> {x.per_day ? "per day" : "one-time"}</span>
                    </p>
                  </div>
                  {max <= 1 ? (
                    <label className="flex cursor-pointer items-center gap-2 text-sm font-medium">
                      <Checkbox checked={q > 0} onCheckedChange={(c) => setQty(x.id, c ? 1 : 0)} aria-label={`Add ${x.name}`} />
                      Add
                    </label>
                  ) : (
                    <div className="flex items-center gap-1 rounded-full border bg-background p-1" role="group" aria-label={`${x.name} quantity`}>
                      <Button type="button" variant="ghost" size="icon" className="rounded-full" onClick={() => setQty(x.id, Math.max(0, q - 1))} disabled={q === 0} aria-label={`Remove one ${x.name}`}>
                        <Minus />
                      </Button>
                      <span className="w-6 text-center text-sm font-semibold tabular" aria-live="polite">
                        {q}
                      </span>
                      <Button type="button" variant="ghost" size="icon" className="rounded-full" onClick={() => setQty(x.id, Math.min(max, q + 1))} disabled={q >= max} aria-label={`Add one ${x.name}`}>
                        <Plus />
                      </Button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="border-t pt-8">
        <h3 className="mb-4 flex items-center gap-2 font-display text-xl font-medium">
          <Tag className="size-5 text-primary" /> Promo code
        </h3>
        <div className="flex max-w-md gap-2">
          <label htmlFor={`${id}-coupon`} className="sr-only">
            Promo code
          </label>
          <input
            id={`${id}-coupon`}
            className={cn(textControl, "uppercase")}
            value={s.couponInput}
            onChange={(e) => update({ couponInput: e.target.value })}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                apply();
              }
            }}
            placeholder="Enter code"
            maxLength={32}
            autoCapitalize="characters"
          />
          <Button type="button" variant="outline" className="h-11 rounded-xl px-5" onClick={apply} disabled={!s.couponInput.trim()}>
            Apply
          </Button>
        </div>
        <div aria-live="polite" className="mt-2 text-sm">
          {s.couponCode && couponApplied && (
            <p className="flex items-center gap-2 font-medium text-primary">
              {couponApplied} applied
              <button type="button" className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground" onClick={() => update({ couponCode: null, couponInput: "" })}>
                <X className="size-3" /> Remove
              </button>
            </p>
          )}
          {s.couponCode && couponError && <p className="text-coral">{couponError}</p>}
        </div>
      </section>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Step 4 — customer details                                           */
/* ------------------------------------------------------------------ */

export function DetailsStep({ s, update, errors, data }: StepProps) {
  const id = useId();
  const maxRiders = Math.max(1, Math.min(2, data.vehicle.seats));
  return (
    <div>
      <StepTitle title="Your details" description="We use these only to confirm your booking and reach you about it." />
      <div className="grid gap-5 sm:grid-cols-2">
        <Field id={`${id}-name`} label="Full name" error={errors.fullName} className="sm:col-span-2">
          <input className={textControl} autoComplete="name" value={s.fullName} onChange={(e) => update({ fullName: e.target.value })} {...fieldAria(`${id}-name`, errors.fullName)} />
        </Field>
        <Field id={`${id}-phone`} label="Mobile number (WhatsApp preferred)" error={errors.phone}>
          <input className={textControl} type="tel" inputMode="tel" autoComplete="tel" value={s.phone} onChange={(e) => update({ phone: e.target.value })} placeholder="+91 98xxx xxxxx" {...fieldAria(`${id}-phone`, errors.phone)} />
        </Field>
        <Field id={`${id}-email`} label="Email" optional error={errors.email}>
          <input className={textControl} type="email" inputMode="email" autoComplete="email" value={s.email} onChange={(e) => update({ email: e.target.value })} {...fieldAria(`${id}-email`, errors.email)} />
        </Field>
        <fieldset className="sm:col-span-2">
          <legend className="mb-2 text-sm font-medium">Number of riders</legend>
          <div className="grid max-w-sm grid-cols-2 gap-2.5">
            {[1, 2].map((n) => (
              <ChoiceCard
                key={n}
                name={`${id}-riders`}
                value={String(n)}
                checked={s.riders === n}
                onSelect={() => update({ riders: n })}
                disabled={n > maxRiders}
                title={n === 1 ? "Just me" : "Two riders"}
              />
            ))}
          </div>
          {errors.riders && <p className="mt-1.5 text-xs font-medium text-destructive">{errors.riders}</p>}
        </fieldset>
        <Field id={`${id}-notes`} label="Special instructions" optional className="sm:col-span-2">
          <textarea className={areaControl} rows={3} maxLength={1000} value={s.specialInstructions} onChange={(e) => update({ specialInstructions: e.target.value })} placeholder="Arriving by late train, need a phone holder, etc." {...fieldAria(`${id}-notes`)} />
        </Field>

        {/* Honeypot: hidden from people and assistive tech */}
        <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
          <label htmlFor={`${id}-website`}>Website</label>
          <input id={`${id}-website`} name="website" tabIndex={-1} autoComplete="off" value={s.website} onChange={(e) => update({ website: e.target.value })} />
        </div>

        <div className="sm:col-span-2">
          <label className={cn("flex cursor-pointer items-start gap-3 rounded-2xl border bg-card p-4 text-sm", errors.acceptTerms && "border-destructive")}>
            <Checkbox
              className="mt-0.5"
              checked={s.acceptTerms}
              onCheckedChange={(c) => update({ acceptTerms: Boolean(c) })}
              aria-invalid={errors.acceptTerms ? true : undefined}
            />
            <span>
              I accept the{" "}
              <Link href="/terms" target="_blank" className="font-medium text-primary underline underline-offset-4">
                rental terms
              </Link>{" "}
              and understand this is a request — it is confirmed only after approval and advance payment.
            </span>
          </label>
          {errors.acceptTerms && (
            <p className="mt-1.5 text-xs font-medium text-destructive" role="alert">
              {errors.acceptTerms}
            </p>
          )}
        </div>
        {data.settings.requiredDocuments && (
          <p className="text-xs leading-relaxed text-muted-foreground sm:col-span-2">
            <span className="font-medium text-foreground">Bring at pickup:</span> {data.settings.requiredDocuments}
          </p>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Step 5 — review                                                     */
/* ------------------------------------------------------------------ */

export function ReviewStep({ s, data, goTo }: StepProps & { goTo: (step: number) => void }) {
  const zoneName = (zid: string | null) => data.zones.find((z) => z.id === zid)?.name ?? "—";
  const rMode = returnMode(s);
  const pickedExtras = data.extras.filter((x) => (s.extras[x.id] ?? 0) > 0);

  return (
    <div>
      <StepTitle title="Review your request" description="Check everything once. You can still edit any section." />
      <div className="divide-y rounded-[1.5rem] border bg-card">
        <ReviewBlock title="Dates" onEdit={() => goTo(0)}>
          <p>
            {formatDateKey(s.pickupDate, { weekday: "short", day: "numeric", month: "short", year: "numeric" })}, {timeLabel(s.pickupTime)}
          </p>
          <p className="text-muted-foreground">
            → {formatDateKey(s.returnDate, { weekday: "short", day: "numeric", month: "short", year: "numeric" })}, {timeLabel(s.returnTime)}
          </p>
        </ReviewBlock>
        <ReviewBlock title="Pickup" onEdit={() => goTo(1)}>
          {s.pickupMode === "shop" ? (
            <p>Collect from our shop{data.settings.shopAddress ? ` · ${data.settings.shopAddress}` : ""}</p>
          ) : (
            <>
              <p>
                Delivery to <span className="font-medium">{s.delivery.hotelName}</span> ({zoneName(s.pickupZoneId)})
              </p>
              <p className="text-muted-foreground">{s.delivery.address}</p>
              {s.delivery.slot && <p className="text-muted-foreground">Slot: {slotText(s.delivery.slot)}</p>}
            </>
          )}
        </ReviewBlock>
        <ReviewBlock title="Return" onEdit={() => goTo(1)}>
          {rMode === "shop" ? (
            <p>Return at our shop</p>
          ) : collectionReusesDelivery(s) ? (
            <p>Collection from {s.delivery.hotelName || "the delivery address"} ({zoneName(effectiveReturnZone(s))})</p>
          ) : (
            <>
              <p>
                Collection from <span className="font-medium">{s.collection.hotelName}</span> ({zoneName(effectiveReturnZone(s))})
              </p>
              <p className="text-muted-foreground">{s.collection.address}</p>
            </>
          )}
        </ReviewBlock>
        <ReviewBlock title="Extras" onEdit={() => goTo(2)}>
          {pickedExtras.length === 0 ? (
            <p className="text-muted-foreground">None</p>
          ) : (
            <p>{pickedExtras.map((x) => `${x.name}${(s.extras[x.id] ?? 0) > 1 ? ` × ${s.extras[x.id]}` : ""}`).join(", ")}</p>
          )}
          {s.couponCode && <p className="text-muted-foreground">Promo code: {s.couponCode}</p>}
        </ReviewBlock>
        <ReviewBlock title="Rider" onEdit={() => goTo(3)}>
          <p className="font-medium">{s.fullName}</p>
          <p className="text-muted-foreground">
            {s.phone}
            {s.email ? ` · ${s.email}` : ""} · {s.riders} rider{s.riders === 1 ? "" : "s"}
          </p>
          {s.specialInstructions && <p className="mt-1 text-muted-foreground">“{s.specialInstructions}”</p>}
        </ReviewBlock>
      </div>
      <ol className="mt-6 space-y-2 rounded-2xl bg-muted/70 p-5 text-sm">
        <li className="font-medium">What happens after you send this:</li>
        <li className="text-muted-foreground">1. Our team checks availability and approves your request (usually quickly during shop hours).</li>
        <li className="text-muted-foreground">2. We share UPI details — you pay the advance shown in the quote.</li>
        <li className="text-muted-foreground">3. Once the payment is verified, your booking is confirmed.</li>
      </ol>
      {data.settings.cancellationPolicy && <p className="mt-4 text-xs leading-relaxed text-muted-foreground">{data.settings.cancellationPolicy}</p>}
    </div>
  );
}

function ReviewBlock({ title, onEdit, children }: { title: string; onEdit: () => void; children: React.ReactNode }) {
  return (
    <div className="flex gap-4 p-4 text-sm sm:p-5">
      <p className="w-20 shrink-0 text-xs font-semibold tracking-wide text-muted-foreground uppercase sm:w-24">{title}</p>
      <div className="min-w-0 flex-1 space-y-0.5 break-words">{children}</div>
      <button type="button" onClick={onEdit} className="inline-flex shrink-0 items-start gap-1 text-xs font-medium text-primary hover:underline" aria-label={`Edit ${title.toLowerCase()}`}>
        <Pencil className="mt-0.5 size-3" /> Edit
      </button>
    </div>
  );
}
