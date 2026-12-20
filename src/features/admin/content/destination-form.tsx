"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ACCESS_TYPE } from "@/lib/status";
import type { AccessType, Destination } from "@/types/db";
import { Field, FormSection, ImageField, SaveBar, SimpleSelect, StringListEditor, SwitchRow, numOrNull, useActionRunner } from "./form-kit";
import { ACCESS_EXPLANATION, ACCESS_TYPES, NO_SCOOTER_ACCESS } from "./schemas";
import { saveDestination } from "./sightseeing-actions";

const CATEGORIES = ["beach", "temple", "fort", "cave", "waterfall", "viewpoint", "town", "nature"];

type FormState = Omit<Destination, "distance_km" | "lat" | "lng" | "display_order"> & { distance_km: string; lat: string; lng: string };

function slugify(s: string) {
  return s.toLowerCase().normalize("NFKD").replace(/[^\w\s-]/g, "").trim().replace(/[\s_]+/g, "-").replace(/-+/g, "-").slice(0, 80);
}

export function DestinationForm({ initial, isNew }: { initial: Destination; isNew: boolean }) {
  const router = useRouter();
  const [f, setF] = useState<FormState>({
    ...initial,
    distance_km: initial.distance_km?.toString() ?? "",
    lat: initial.lat?.toString() ?? "",
    lng: initial.lng?.toString() ?? "",
  });
  const [slugTouched, setSlugTouched] = useState(!isNew);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const { pending, run } = useActionRunner();
  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setF((s) => ({ ...s, [k]: v }));

  const noRoad = NO_SCOOTER_ACCESS.includes(f.access_type);
  const mismatch = useMemo(() => f.scooter_accessible && noRoad, [f.scooter_accessible, noRoad]);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setErrors({});
    run(
      () =>
        saveDestination(
          {
            ...f,
            distance_km: numOrNull(f.distance_km),
            lat: numOrNull(f.lat),
            lng: numOrNull(f.lng),
          },
          isNew,
        ),
      {
        onSuccess: ({ id }) => (isNew ? router.push(`/admin/sightseeing/destinations/${id}`) : router.refresh()),
        onError: (r) => setErrors(r.fieldErrors ?? {}),
      },
    );
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      <FormSection title="Basics" description="How the place appears in lists and on its own page.">
        <Field label="Name" required error={errors.name}>
          <Input
            value={f.name}
            onChange={(e) => {
              set("name", e.target.value);
              if (!slugTouched) set("slug", slugify(e.target.value));
            }}
            placeholder="Om Beach"
          />
        </Field>
        <Field label="URL slug" required error={errors.slug} hint={`Page address: /explore/${f.slug || "…"}`}>
          <Input
            value={f.slug}
            onChange={(e) => {
              setSlugTouched(true);
              set("slug", e.target.value.toLowerCase());
            }}
            placeholder="om-beach"
          />
        </Field>
        <Field label="Category" required error={errors.category} hint="Used for filters (beach, temple, fort…).">
          <Input value={f.category} onChange={(e) => set("category", e.target.value.toLowerCase())} list="destination-categories" />
          <datalist id="destination-categories">
            {CATEGORIES.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </Field>
        <Field label="Tagline" error={errors.tagline} hint="One short line under the name.">
          <Input value={f.tagline} onChange={(e) => set("tagline", e.target.value)} placeholder="The beach shaped like the sacred Om" />
        </Field>
        <Field label="Summary" className="sm:col-span-2" error={errors.summary} hint="1–2 sentences shown on cards.">
          <Textarea value={f.summary} onChange={(e) => set("summary", e.target.value)} rows={2} />
        </Field>
        <Field label="Full description" className="sm:col-span-2" error={errors.description}>
          <Textarea value={f.description} onChange={(e) => set("description", e.target.value)} rows={6} />
        </Field>
        <SwitchRow
          className="sm:col-span-2"
          label="Published on the website"
          description="Hidden destinations stay here for editing but are not shown to customers."
          checked={f.is_published}
          onChange={(v) => set("is_published", v)}
        />
      </FormSection>

      <FormSection title="Hero image" description="Use your own photo or a properly licensed image, and credit the photographer.">
        <Field label="Image" className="sm:col-span-2" error={errors.hero_image_url}>
          <ImageField value={f.hero_image_url} onChange={(v) => set("hero_image_url", v)} folder={`destinations/${f.id}`} />
        </Field>
        <Field label="Image credit" className="sm:col-span-2" hint="e.g. “Photographer name, CC BY-SA 4.0, via Wikimedia Commons”.">
          <Input value={f.hero_image_credit} onChange={(e) => set("hero_image_credit", e.target.value)} />
        </Field>
      </FormSection>

      <FormSection title="Getting there" description="Be precise — riders plan their day from this. Never suggest a scooter can reach a place that has no road.">
        <Field label="Access type" required className="sm:col-span-2" error={errors.access_type}>
          <SimpleSelect<AccessType>
            value={f.access_type}
            onChange={(v) => {
              set("access_type", v);
              if (NO_SCOOTER_ACCESS.includes(v)) set("scooter_accessible", false);
              else if (ACCESS_TYPE[v].scooter && !f.scooter_accessible) set("scooter_accessible", true);
            }}
            options={ACCESS_TYPES.map((a) => ({ value: a, label: ACCESS_TYPE[a].label }))}
          />
          <p className="rounded-lg bg-muted/60 px-3 py-2 text-xs leading-relaxed text-muted-foreground">
            <strong className="font-medium text-foreground">{ACCESS_TYPE[f.access_type].short}:</strong> {ACCESS_EXPLANATION[f.access_type]}
          </p>
        </Field>
        <SwitchRow
          className="sm:col-span-2"
          label="Scooter accessible"
          description={noRoad ? "Not possible for this access type — there is no road to this place." : "Riders can reach this place (or its parking) on a scooter."}
          checked={f.scooter_accessible}
          onChange={(v) => set("scooter_accessible", v)}
          disabled={noRoad && !f.scooter_accessible}
        />
        {(mismatch || errors.scooter_accessible) && (
          <p className="flex items-start gap-2 rounded-lg border border-amber-300/60 bg-amber-50 px-3 py-2 text-xs text-amber-900 sm:col-span-2 dark:bg-amber-950/30 dark:text-amber-200">
            <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
            {errors.scooter_accessible ?? "This access type has no road. Switch “Scooter accessible” off before saving."}
          </p>
        )}
        <Field label="Distance from Gokarna (km)" error={errors.distance_km}>
          <Input inputMode="decimal" value={f.distance_km} onChange={(e) => set("distance_km", e.target.value)} placeholder="6.5" />
        </Field>
        <Field label="Travel time" hint="e.g. “15 min ride + 20 min walk”.">
          <Input value={f.travel_time} onChange={(e) => set("travel_time", e.target.value)} />
        </Field>
        <Field label="Access notes" className="sm:col-span-2" hint="Road condition, where to leave the road, trail length, boat timings.">
          <Textarea value={f.access_notes} onChange={(e) => set("access_notes", e.target.value)} rows={3} />
        </Field>
        <Field label="Parking" hint="Where to park and whether it is paid.">
          <Input value={f.parking_info} onChange={(e) => set("parking_info", e.target.value)} />
        </Field>
        <Field label="Entry fee" hint="Leave empty if free.">
          <Input value={f.entry_fee} onChange={(e) => set("entry_fee", e.target.value)} />
        </Field>
        <Field label="Safety notes" className="sm:col-span-2" hint="Currents, tides, steep paths, monsoon closures.">
          <Textarea value={f.safety_notes} onChange={(e) => set("safety_notes", e.target.value)} rows={3} />
        </Field>
        <Field label="Best time to visit">
          <Input value={f.best_time} onChange={(e) => set("best_time", e.target.value)} placeholder="October – March, early morning" />
        </Field>
        <Field label="Google Maps link" error={errors.map_url}>
          <Input value={f.map_url} onChange={(e) => set("map_url", e.target.value)} placeholder="https://maps.app.goo.gl/…" />
        </Field>
        <Field label="Latitude" error={errors.lat}>
          <Input inputMode="decimal" value={f.lat} onChange={(e) => set("lat", e.target.value)} placeholder="14.5196" />
        </Field>
        <Field label="Longitude" error={errors.lng}>
          <Input inputMode="decimal" value={f.lng} onChange={(e) => set("lng", e.target.value)} placeholder="74.3166" />
        </Field>
      </FormSection>

      <FormSection title="Highlights & nearby" description="Short bullet points.">
        <Field label="Highlights">
          <StringListEditor value={f.highlights} onChange={(v) => set("highlights", v)} placeholder="Sunset from the headland" addLabel="Add highlight" />
        </Field>
        <Field label="Nearby places">
          <StringListEditor value={f.nearby} onChange={(v) => set("nearby", v)} placeholder="Kudle Beach" addLabel="Add nearby place" />
        </Field>
      </FormSection>

      <SaveBar pending={pending} label={isNew ? "Create destination" : "Save destination"} />
    </form>
  );
}
