"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ACCESS_TYPE } from "@/lib/status";
import type { AccessType, Destination, RouteDuration, RouteStop, SightseeingRoute } from "@/types/db";
import { Field, FormSection, ImageField, SaveBar, SimpleSelect, StringListEditor, SwitchRow, numOrNull, useActionRunner } from "./form-kit";
import { ACCESS_TYPES, ROUTE_DURATION_LABEL } from "./schemas";
import { saveRoute } from "./sightseeing-actions";

type DestOption = Pick<Destination, "slug" | "name" | "access_type">;
const NONE = "__none__";

function slugify(s: string) {
  return s.toLowerCase().normalize("NFKD").replace(/[^\w\s-]/g, "").trim().replace(/[\s_]+/g, "-").replace(/-+/g, "-").slice(0, 80);
}

export function RouteForm({ initial, isNew, destinations }: { initial: SightseeingRoute; isNew: boolean; destinations: DestOption[] }) {
  const router = useRouter();
  const [f, setF] = useState({ ...initial, total_distance_km: initial.total_distance_km?.toString() ?? "" });
  const [slugTouched, setSlugTouched] = useState(!isNew);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const { pending, run } = useActionRunner();
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((s) => ({ ...s, [k]: v }));

  const setStop = (i: number, patch: Partial<RouteStop>) => set("stops", f.stops.map((s, idx) => (idx === i ? { ...s, ...patch } : s)));
  const moveStop = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= f.stops.length) return;
    const next = [...f.stops];
    [next[i], next[j]] = [next[j], next[i]];
    set("stops", next);
  };

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setErrors({});
    run(() => saveRoute({ ...f, total_distance_km: numOrNull(f.total_distance_km) }, isNew), {
      onSuccess: ({ id }) => (isNew ? router.push(`/admin/sightseeing/routes/${id}`) : router.refresh()),
      onError: (r) => setErrors(r.fieldErrors ?? {}),
    });
  }

  const destOptions = [{ value: NONE, label: "No linked destination" }, ...destinations.map((d) => ({ value: d.slug, label: d.name }))];

  return (
    <form onSubmit={submit} className="space-y-5">
      <FormSection title="Route" description="A suggested scooter itinerary shown on the sightseeing page.">
        <Field label="Title" required error={errors.title}>
          <Input
            value={f.title}
            onChange={(e) => {
              set("title", e.target.value);
              if (!slugTouched) set("slug", slugify(e.target.value));
            }}
            placeholder="Five beaches in one day"
          />
        </Field>
        <Field label="URL slug" required error={errors.slug}>
          <Input
            value={f.slug}
            onChange={(e) => {
              setSlugTouched(true);
              set("slug", e.target.value.toLowerCase());
            }}
          />
        </Field>
        <Field label="Duration" required>
          <SimpleSelect<RouteDuration>
            value={f.duration}
            onChange={(v) => set("duration", v)}
            options={(Object.keys(ROUTE_DURATION_LABEL) as RouteDuration[]).map((d) => ({ value: d, label: ROUTE_DURATION_LABEL[d] }))}
          />
        </Field>
        <Field label="Total distance (km)" error={errors.total_distance_km}>
          <Input inputMode="decimal" value={f.total_distance_km} onChange={(e) => set("total_distance_km", e.target.value)} />
        </Field>
        <Field label="Summary" className="sm:col-span-2">
          <Textarea value={f.summary} onChange={(e) => set("summary", e.target.value)} rows={3} />
        </Field>
        <Field label="Hero image" className="sm:col-span-2" error={errors.hero_image_url}>
          <ImageField value={f.hero_image_url} onChange={(v) => set("hero_image_url", v)} folder={`routes/${f.id}`} />
        </Field>
        <SwitchRow className="sm:col-span-2" label="Published on the website" checked={f.is_published} onChange={(v) => set("is_published", v)} />
      </FormSection>

      <section className="rounded-xl border bg-card">
        <div className="flex items-center justify-between gap-3 border-b px-4 py-3 sm:px-5">
          <div>
            <h2 className="text-sm font-semibold">Stops</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">In riding order. Choose how each stop is reached — riders must know when they will walk or take a boat.</p>
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => set("stops", [...f.stops, { destination_slug: "", time: "", title: "", note: "", access: "road" }])}
          >
            <Plus /> Add stop
          </Button>
        </div>
        {errors.stops && <p className="px-5 pt-3 text-xs text-destructive">{errors.stops}</p>}
        <ol className="divide-y">
          {f.stops.map((s, i) => (
            <li key={i} className="grid gap-3 p-4 sm:grid-cols-[2rem_1fr] sm:p-5">
              <div className="flex items-center gap-1 sm:flex-col">
                <span className="flex size-7 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">{i + 1}</span>
                <Button type="button" variant="ghost" size="icon-xs" onClick={() => moveStop(i, -1)} disabled={i === 0} aria-label="Move stop up">
                  <ArrowUp />
                </Button>
                <Button type="button" variant="ghost" size="icon-xs" onClick={() => moveStop(i, 1)} disabled={i === f.stops.length - 1} aria-label="Move stop down">
                  <ArrowDown />
                </Button>
                <Button type="button" variant="ghost" size="icon-xs" onClick={() => set("stops", f.stops.filter((_, idx) => idx !== i))} aria-label="Remove stop" className="ml-auto sm:ml-0">
                  <Trash2 />
                </Button>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Field label="Destination" className="lg:col-span-2">
                  <SimpleSelect<string>
                    value={s.destination_slug || NONE}
                    options={destOptions}
                    onChange={(v) => {
                      const dest = destinations.find((d) => d.slug === v);
                      setStop(i, {
                        destination_slug: v === NONE ? "" : v,
                        ...(dest ? { access: dest.access_type, title: s.title || dest.name } : {}),
                      });
                    }}
                  />
                </Field>
                <Field label="Time">
                  <Input value={s.time} onChange={(e) => setStop(i, { time: e.target.value })} placeholder="08:00" />
                </Field>
                <Field label="Access">
                  <SimpleSelect<AccessType> value={s.access} onChange={(v) => setStop(i, { access: v })} options={ACCESS_TYPES.map((a) => ({ value: a, label: ACCESS_TYPE[a].short }))} />
                </Field>
                <Field label="Stop title" className="sm:col-span-2" required error={errors[`stops.${i}.title`]}>
                  <Input value={s.title} onChange={(e) => setStop(i, { title: e.target.value })} placeholder="Sunrise at Om Beach" />
                </Field>
                <Field label="Note" className="sm:col-span-2">
                  <Input value={s.note} onChange={(e) => setStop(i, { note: e.target.value })} placeholder="Park at the top car park, 10 min walk down" />
                </Field>
              </div>
            </li>
          ))}
          {f.stops.length === 0 && <li className="p-6 text-center text-sm text-muted-foreground">No stops yet.</li>}
        </ol>
      </section>

      <FormSection title="Tips">
        <div className="sm:col-span-2">
          <StringListEditor value={f.tips} onChange={(v) => set("tips", v)} placeholder="Carry water and cash" addLabel="Add tip" multiline />
        </div>
      </FormSection>

      <SaveBar pending={pending} label={isNew ? "Create route" : "Save route"} />
    </form>
  );
}
