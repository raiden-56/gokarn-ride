"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { BusinessSettings } from "@/types/db";
import { Field, FormSection, ImageField, SaveBar, SimpleSelect, StringListEditor, SwitchRow, numOrNull, useActionRunner } from "@/features/admin/content/form-kit";
import { saveBusinessSettings } from "./actions";
import type { SettingsInput } from "./schema";

const NUMERIC = [
  "shop_lat", "shop_lng", "grace_minutes", "half_day_max_hours", "min_rental_hours", "max_rental_days", "min_lead_minutes", "turnaround_minutes",
  "late_fee_per_hour", "late_fee_cap_per_day", "quotation_validity_hours", "hold_expiry_hours", "advance_percent", "advance_min_amount",
  "delivery_max_radius_km", "delivery_min_hours",
] as const;
type NumKey = (typeof NUMERIC)[number];
const NULLABLE: NumKey[] = ["shop_lat", "shop_lng", "late_fee_cap_per_day", "delivery_max_radius_km"];

type Editable = Omit<BusinessSettings, "id" | "timezone" | "currency" | "updated_at">;
type FormState = Omit<Editable, NumKey> & Record<NumKey, string>;

const SECTIONS = [
  ["profile", "Business profile"],
  ["billing", "Billing"],
  ["holds", "Quotations & holds"],
  ["payments", "Payments"],
  ["delivery", "Delivery"],
  ["content", "Website content"],
] as const;

function toForm(s: BusinessSettings): FormState {
  const { id: _id, timezone: _tz, currency: _cur, updated_at: _u, ...rest } = s;
  void _id; void _tz; void _cur; void _u;
  const out = { ...rest } as unknown as FormState;
  for (const k of NUMERIC) out[k] = s[k] == null ? "" : String(s[k]);
  out.calendar_day_cutoff = (s.calendar_day_cutoff ?? "10:00").slice(0, 5);
  out.delivery_slots = Array.isArray(s.delivery_slots) ? s.delivery_slots : [];
  out.collection_slots = Array.isArray(s.collection_slots) ? s.collection_slots : [];
  return out;
}

export function SettingsForm({ settings }: { settings: BusinessSettings }) {
  const router = useRouter();
  const initial = useMemo(() => toForm(settings), [settings]);
  const [f, setF] = useState<FormState>(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const { pending, run } = useActionRunner();
  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setF((s) => ({ ...s, [k]: v }));
  const dirty = JSON.stringify(f) !== JSON.stringify(initial);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setErrors({});
    const payload: Record<string, unknown> = { ...f };
    for (const k of NUMERIC) {
      const n = numOrNull(f[k]);
      payload[k] = n === null && !NULLABLE.includes(k) ? NaN : n;
    }
    payload.delivery_slots = f.delivery_slots.map((s) => s.replace(/\s/g, "")).filter(Boolean);
    payload.collection_slots = f.collection_slots.map((s) => s.replace(/\s/g, "")).filter(Boolean);
    run(() => saveBusinessSettings(payload as SettingsInput), {
      onSuccess: () => router.refresh(),
      onError: (r) => {
        setErrors(r.fieldErrors ?? {});
        const first = Object.keys(r.fieldErrors ?? {})[0];
        if (first) document.getElementById(`s-${first.split(".")[0]}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
      },
    });
  }

  const num = (k: NumKey, props: { suffix?: string; step?: string; placeholder?: string } = {}) => (
    <div className="relative">
      <Input id={`s-${k}`} inputMode="decimal" value={f[k]} onChange={(e) => set(k, e.target.value)} placeholder={props.placeholder} aria-invalid={!!errors[k]} className={props.suffix ? "pr-14" : undefined} />
      {props.suffix && <span className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center text-xs text-muted-foreground">{props.suffix}</span>}
    </div>
  );
  const txt = (k: keyof FormState, placeholder?: string) => (
    <Input id={`s-${String(k)}`} value={f[k] as string} onChange={(e) => set(k, e.target.value as never)} placeholder={placeholder} aria-invalid={!!errors[k as string]} />
  );
  const area = (k: keyof FormState, rows = 4) => (
    <Textarea id={`s-${String(k)}`} value={f[k] as string} onChange={(e) => set(k, e.target.value as never)} rows={rows} aria-invalid={!!errors[k as string]} />
  );

  return (
    <form onSubmit={submit} className="space-y-5">
      <nav className="-mx-4 overflow-x-auto px-4 lg:mx-0 lg:px-0" aria-label="Settings sections">
        <ul className="flex min-w-max gap-1">
          {SECTIONS.map(([id, label]) => (
            <li key={id}>
              <a href={`#${id}`} className="inline-block rounded-lg border bg-card px-3 py-1.5 text-sm text-muted-foreground hover:text-foreground">
                {label}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <div id="profile" className="scroll-mt-20">
        <FormSection title="Business profile" description="Shown in the website header, footer, contact page, WhatsApp messages and payment instructions.">
          <Field label="Business name" required error={errors.business_name}>{txt("business_name")}</Field>
          <Field label="Tagline" error={errors.tagline} hint="Short line used in page titles and the footer.">{txt("tagline")}</Field>
          <Field label="Phone (display)" error={errors.phone} hint="As customers should dial it, e.g. +91 98765 43210.">{txt("phone")}</Field>
          <Field label="WhatsApp number" error={errors.whatsapp_number} hint="Digits only with country code, no + or spaces — e.g. 919876543210. Used for all “Chat on WhatsApp” links.">
            {txt("whatsapp_number", "919876543210")}
          </Field>
          <Field label="Email" error={errors.email}>{txt("email")}</Field>
          <Field label="Opening hours" error={errors.opening_hours} hint="e.g. Every day, 8:00 am – 8:00 pm">{txt("opening_hours")}</Field>
          <Field label="Shop address" className="sm:col-span-2" error={errors.shop_address}>{area("shop_address", 2)}</Field>
          <Field label="Google Maps link" error={errors.shop_map_url} hint="Used for “Get directions”.">{txt("shop_map_url", "https://maps.app.goo.gl/…")}</Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Latitude" error={errors.shop_lat}>{num("shop_lat", { placeholder: "14.5479" })}</Field>
            <Field label="Longitude" error={errors.shop_lng}>{num("shop_lng", { placeholder: "74.3188" })}</Field>
          </div>
          <Field label="UPI ID" error={errors.upi_id} hint="Customers pay the advance here. Double-check it — wrong IDs send money elsewhere.">{txt("upi_id", "gokarnaride@okicici")}</Field>
          <Field label="UPI payee name" error={errors.upi_payee_name} hint="The name customers should see in their UPI app.">{txt("upi_payee_name")}</Field>
          <Field label="Instagram URL" error={errors.social_instagram}>{txt("social_instagram", "https://instagram.com/…")}</Field>
        </FormSection>
      </div>

      <div id="billing" className="scroll-mt-20">
        <FormSection title="Billing" description="How rental days are counted in every quotation. Changes apply to new quotations only — confirmed bookings keep their price.">
          <Field label="Billing mode" hint={f.billing_mode === "rolling_24h" ? "Each 24 hours from pickup is one day (9 am → 9 am next day = 1 day)." : "Each calendar day touched counts, with the cutoff time below deciding when a new day starts."}>
            <SimpleSelect
              value={f.billing_mode}
              onChange={(v) => set("billing_mode", v)}
              options={[
                { value: "rolling_24h", label: "Rolling 24 hours" },
                { value: "calendar_day", label: "Calendar day" },
              ]}
            />
          </Field>
          <Field label="Calendar-day cutoff" error={errors.calendar_day_cutoff} hint="Calendar-day mode only: returns after this time count an extra day.">
            <Input id="s-calendar_day_cutoff" type="time" value={f.calendar_day_cutoff} onChange={(e) => set("calendar_day_cutoff", e.target.value)} disabled={f.billing_mode !== "calendar_day"} />
          </Field>
          <Field label="Grace period" error={errors.grace_minutes} hint="Extra minutes after a full day before anything more is charged.">{num("grace_minutes", { suffix: "min" })}</Field>
          <Field label="Partial days" hint={f.partial_day_mode === "full_day" ? "Any time beyond the grace period is charged as a full day." : f.partial_day_mode === "hourly" ? "Extra hours are charged at the vehicle's hourly rate (capped at one day)." : "Short extra time is charged as half a day; longer counts as a full day."}>
            <SimpleSelect
              value={f.partial_day_mode}
              onChange={(v) => set("partial_day_mode", v)}
              options={[
                { value: "full_day", label: "Charge a full day" },
                { value: "hourly", label: "Charge hourly" },
                { value: "half_day", label: "Charge a half day" },
              ]}
            />
          </Field>
          <Field label="Half-day limit" error={errors.half_day_max_hours} hint="Half-day mode: up to this many extra hours count as half a day.">{num("half_day_max_hours", { suffix: "hours" })}</Field>
          <Field label="Minimum rental" error={errors.min_rental_hours} hint="Shortest rental customers can request.">{num("min_rental_hours", { suffix: "hours" })}</Field>
          <Field label="Maximum rental" error={errors.max_rental_days} hint="Longest rental accepted online.">{num("max_rental_days", { suffix: "days" })}</Field>
          <Field label="Minimum notice" error={errors.min_lead_minutes} hint="How far ahead of pickup a request must be made.">{num("min_lead_minutes", { suffix: "min" })}</Field>
          <Field label="Turnaround between rentals" error={errors.turnaround_minutes} hint="Buffer kept free after each return for cleaning and checks.">{num("turnaround_minutes", { suffix: "min" })}</Field>
          <Field label="Late fee per hour" error={errors.late_fee_per_hour} hint="Charged after the grace period when a vehicle comes back late.">{num("late_fee_per_hour", { suffix: "₹" })}</Field>
          <Field label="Late fee cap per day" error={errors.late_fee_cap_per_day} hint="Maximum late fee per 24 hours. Leave empty for no cap.">{num("late_fee_cap_per_day", { suffix: "₹" })}</Field>
        </FormSection>
      </div>

      <div id="holds" className="scroll-mt-20">
        <FormSection title="Quotations & holds" description="What happens between a customer's request and a confirmed booking.">
          <Field label="Quotation valid for" error={errors.quotation_validity_hours} hint="How long a quotation sent to a customer stays valid.">{num("quotation_validity_hours", { suffix: "hours" })}</Field>
          <Field label="Payment hold" error={errors.hold_expiry_hours} hint="After approval the vehicle is held this long while you wait for the advance.">{num("hold_expiry_hours", { suffix: "hours" })}</Field>
          <Field label="When a hold expires" className="sm:col-span-2" hint="Expire: the booking closes and the vehicle is released. Revert: the vehicle is released and the request goes back to “Pending confirmation” for you to decide.">
            <SimpleSelect
              value={f.hold_expiry_action}
              onChange={(v) => set("hold_expiry_action", v)}
              options={[
                { value: "expire", label: "Expire the booking" },
                { value: "revert_to_pending", label: "Return the request to pending" },
              ]}
            />
          </Field>
          <SwitchRow
            className="sm:col-span-2"
            label="Auto-confirm when the advance is verified"
            description="On: verifying the advance payment confirms the booking immediately. Off: an admin confirms each booking manually after verification."
            checked={f.auto_confirm_on_payment}
            onChange={(v) => set("auto_confirm_on_payment", v)}
          />
        </FormSection>
      </div>

      <div id="payments" className="scroll-mt-20">
        <FormSection title="Payments" description="Advance needed to confirm a booking. Payments are recorded and verified manually — nothing is charged automatically.">
          <Field label="Advance" error={errors.advance_percent} hint="Percentage of the rental total.">{num("advance_percent", { suffix: "%" })}</Field>
          <Field label="Minimum advance" error={errors.advance_min_amount} hint="The advance is never less than this (or the total, if smaller).">{num("advance_min_amount", { suffix: "₹" })}</Field>
          <Field label="Balance policy" className="sm:col-span-2" error={errors.balance_policy} hint="Shown on quotations and the booking page.">{area("balance_policy", 2)}</Field>
        </FormSection>
      </div>

      <div id="delivery" className="scroll-mt-20">
        <FormSection title="Delivery & collection" description="Delivery to hotels and homestays. Fees per area come from the delivery zones.">
          <SwitchRow className="sm:col-span-2" label="Offer delivery to customers' stays" description="When off, customers can only choose shop pickup." checked={f.delivery_enabled} onChange={(v) => set("delivery_enabled", v)} />
          <Field label="Maximum delivery radius" error={errors.delivery_max_radius_km} hint="From the shop. Leave empty for no limit.">{num("delivery_max_radius_km", { suffix: "km" })}</Field>
          <Field label="Minimum rental for delivery" error={errors.delivery_min_hours} hint="Shorter rentals must be picked up at the shop.">{num("delivery_min_hours", { suffix: "hours" })}</Field>
          <Field label="Delivery time slots" error={Object.entries(errors).find(([k]) => k.startsWith("delivery_slots"))?.[1]} hint="Format HH:MM-HH:MM (24-hour), e.g. 08:00-10:00.">
            <StringListEditor value={f.delivery_slots} onChange={(v) => set("delivery_slots", v)} placeholder="08:00-10:00" addLabel="Add slot" max={24} />
          </Field>
          <Field label="Collection time slots" error={Object.entries(errors).find(([k]) => k.startsWith("collection_slots"))?.[1]} hint="When staff can collect vehicles from customers.">
            <StringListEditor value={f.collection_slots} onChange={(v) => set("collection_slots", v)} placeholder="17:00-19:00" addLabel="Add slot" max={24} />
          </Field>
        </FormSection>
      </div>

      <div id="content" className="scroll-mt-20">
        <FormSection title="Website content" description="Policies and instructions shown to customers. Keep them accurate — customers rely on them.">
          <Field label="Pickup instructions" className="sm:col-span-2" error={errors.pickup_instructions}>{area("pickup_instructions")}</Field>
          <Field label="Return instructions" className="sm:col-span-2" error={errors.return_instructions}>{area("return_instructions")}</Field>
          <Field label="Required documents" className="sm:col-span-2" error={errors.required_documents} hint="e.g. original driving licence + one government photo ID per rider.">{area("required_documents", 3)}</Field>
          <Field label="Cancellation policy" className="sm:col-span-2" error={errors.cancellation_policy}>{area("cancellation_policy", 6)}</Field>
          <Field label="Rental terms" className="sm:col-span-2" error={errors.rental_terms} hint="Shown on the terms page and accepted at handover.">{area("rental_terms", 10)}</Field>
          <Field label="About us story" className="sm:col-span-2" error={errors.about_story}>{area("about_story", 6)}</Field>
          <Field label="Home page hero image" className="sm:col-span-2" error={errors.hero_image_url} hint="Leave empty to use the built-in photo.">
            <ImageField value={f.hero_image_url} onChange={(v) => set("hero_image_url", v)} folder="site" />
          </Field>
          <Field label="Home page hero video URL" className="sm:col-span-2" error={errors.hero_video_url} hint="Optional MP4/WebM link. Shown muted behind the hero; the image is used on slow connections and for reduced motion.">
            {txt("hero_video_url", "https://…/hero.mp4")}
          </Field>
        </FormSection>
      </div>

      <SaveBar pending={pending} dirty={dirty} label="Save settings">
        {dirty && <span className="mr-auto text-xs text-muted-foreground">Unsaved changes</span>}
      </SaveBar>
    </form>
  );
}
