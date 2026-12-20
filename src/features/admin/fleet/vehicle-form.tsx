"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { GripVertical, Plus, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Panel } from "@/components/admin/page-header";
import type { Vehicle, VehicleCategory } from "@/types/db";
import { saveVehicle } from "./actions";
import { Field, numStr, SimpleSelect, SubmitButton, toNum, useRunner } from "./kit";

export function slugify(s: string) {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/[\s_]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80);
}

type FormState = Record<
  | "name" | "slug" | "brand" | "model" | "category_id" | "vehicle_type" | "transmission" | "engine_cc" | "seats" | "helmets_included"
  | "fuel_type" | "mileage_kmpl" | "fuel_capacity_l" | "top_speed_kmph" | "weight_kg" | "description" | "base_daily_rate"
  | "hourly_rate" | "weekly_rate" | "monthly_rate" | "security_deposit" | "min_rental_hours" | "display_order",
  string
> & { features: string[]; is_featured: boolean; is_published: boolean };

function initial(v?: Vehicle | null): FormState {
  return {
    name: v?.name ?? "",
    slug: v?.slug ?? "",
    brand: v?.brand ?? "",
    model: v?.model ?? "",
    category_id: v?.category_id ?? "",
    vehicle_type: v?.vehicle_type ?? "scooter",
    transmission: v?.transmission ?? "automatic",
    engine_cc: numStr(v?.engine_cc),
    seats: String(v?.seats ?? 2),
    helmets_included: String(v?.helmets_included ?? 2),
    fuel_type: v?.fuel_type ?? "Petrol",
    mileage_kmpl: numStr(v?.mileage_kmpl),
    fuel_capacity_l: numStr(v?.fuel_capacity_l),
    top_speed_kmph: numStr(v?.top_speed_kmph),
    weight_kg: numStr(v?.weight_kg),
    description: v?.description ?? "",
    features: v?.features ?? [],
    base_daily_rate: numStr(v?.base_daily_rate),
    hourly_rate: numStr(v?.hourly_rate),
    weekly_rate: numStr(v?.weekly_rate),
    monthly_rate: numStr(v?.monthly_rate),
    security_deposit: numStr(v?.security_deposit ?? 0),
    min_rental_hours: numStr(v?.min_rental_hours),
    is_featured: v?.is_featured ?? false,
    is_published: v?.is_published ?? false,
    display_order: String(v?.display_order ?? 0),
  };
}

export function VehicleForm({ vehicle, categories, canEdit }: { vehicle?: Vehicle | null; categories: VehicleCategory[]; canEdit: boolean }) {
  const router = useRouter();
  const { pending, run } = useRunner();
  const [f, setF] = useState<FormState>(() => initial(vehicle));
  const [slugTouched, setSlugTouched] = useState(!!vehicle);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [newFeature, setNewFeature] = useState("");

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setF((p) => ({ ...p, [k]: v }));
  const text = (k: keyof FormState) => ({
    id: k,
    value: f[k] as string,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => set(k, e.target.value as never),
    "aria-invalid": !!errors[k] || undefined,
  });

  function addFeature() {
    const t = newFeature.trim();
    if (!t || f.features.includes(t)) return;
    set("features", [...f.features, t]);
    setNewFeature("");
  }
  function moveFeature(i: number, d: -1 | 1) {
    const arr = [...f.features];
    const j = i + d;
    if (j < 0 || j >= arr.length) return;
    [arr[i], arr[j]] = [arr[j], arr[i]];
    set("features", arr);
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const payload = {
      id: vehicle?.id,
      name: f.name,
      slug: f.slug || slugify(f.name),
      brand: f.brand,
      model: f.model,
      category_id: f.category_id || null,
      vehicle_type: f.vehicle_type,
      transmission: f.transmission,
      engine_cc: toNum(f.engine_cc),
      seats: toNum(f.seats) ?? 2,
      helmets_included: toNum(f.helmets_included) ?? 0,
      fuel_type: f.fuel_type,
      mileage_kmpl: toNum(f.mileage_kmpl),
      fuel_capacity_l: toNum(f.fuel_capacity_l),
      top_speed_kmph: toNum(f.top_speed_kmph),
      weight_kg: toNum(f.weight_kg),
      description: f.description,
      features: f.features,
      base_daily_rate: toNum(f.base_daily_rate) ?? 0,
      hourly_rate: toNum(f.hourly_rate),
      weekly_rate: toNum(f.weekly_rate),
      monthly_rate: toNum(f.monthly_rate),
      security_deposit: toNum(f.security_deposit) ?? 0,
      min_rental_hours: toNum(f.min_rental_hours),
      is_featured: f.is_featured,
      is_published: f.is_published,
      display_order: toNum(f.display_order) ?? 0,
    };
    run(
      async () => {
        const res = await saveVehicle(payload);
        setErrors(res.ok ? {} : (res.fieldErrors ?? {}));
        return res;
      },
      {
        onSuccess: (d) => {
          if (!vehicle) router.push(`/admin/fleet/${d.id}`);
        },
      },
    );
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      <fieldset disabled={!canEdit || pending} className="space-y-5">
        <Panel title="Listing" description="How the vehicle appears to customers.">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Vehicle name" htmlFor="name" error={errors.name} className="sm:col-span-2">
              <Input
                {...text("name")}
                placeholder="Honda Activa 6G"
                onChange={(e) => {
                  set("name", e.target.value);
                  if (!slugTouched) set("slug", slugify(e.target.value));
                }}
              />
            </Field>
            <Field label="URL slug" htmlFor="slug" error={errors.slug} hint={`/scooters/${f.slug || "…"}`}>
              <Input
                {...text("slug")}
                onChange={(e) => {
                  setSlugTouched(true);
                  set("slug", e.target.value.toLowerCase());
                }}
              />
            </Field>
            <Field label="Category">
              <SimpleSelect
                value={f.category_id}
                onChange={(v) => set("category_id", v)}
                placeholder="No category"
                options={categories.map((c) => ({ value: c.id, label: c.name }))}
              />
            </Field>
            <Field label="Brand" htmlFor="brand" error={errors.brand}>
              <Input {...text("brand")} placeholder="Honda" />
            </Field>
            <Field label="Model" htmlFor="model">
              <Input {...text("model")} placeholder="Activa 6G" />
            </Field>
            <Field label="Description" htmlFor="description" className="sm:col-span-2">
              <Textarea {...text("description")} rows={4} placeholder="Light, frugal and easy on Gokarna's beach roads…" />
            </Field>
            <div className="space-y-1.5 sm:col-span-2">
              <p className="text-xs font-medium text-foreground/80">Features</p>
              {f.features.length > 0 && (
                <ul className="space-y-1.5">
                  {f.features.map((feat, i) => (
                    <li key={`${feat}-${i}`} className="flex items-center gap-1.5 rounded-lg border bg-background px-2 py-1.5 text-sm">
                      <GripVertical className="size-4 text-muted-foreground" aria-hidden />
                      <Input
                        value={feat}
                        className="h-7 flex-1 border-0 px-1 shadow-none focus-visible:ring-0"
                        onChange={(e) => set("features", f.features.map((x, j) => (j === i ? e.target.value : x)))}
                        aria-label={`Feature ${i + 1}`}
                      />
                      <Button type="button" variant="ghost" size="icon-xs" onClick={() => moveFeature(i, -1)} aria-label="Move up" disabled={i === 0}>
                        ↑
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        onClick={() => moveFeature(i, 1)}
                        aria-label="Move down"
                        disabled={i === f.features.length - 1}
                      >
                        ↓
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        onClick={() => set("features", f.features.filter((_, j) => j !== i))}
                        aria-label="Remove feature"
                      >
                        <X />
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
              <div className="flex gap-2">
                <Input
                  value={newFeature}
                  onChange={(e) => setNewFeature(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addFeature();
                    }
                  }}
                  placeholder="e.g. Phone holder mount"
                />
                <Button type="button" variant="outline" onClick={addFeature}>
                  <Plus /> Add
                </Button>
              </div>
            </div>
          </div>
        </Panel>

        <Panel title="Specifications">
          <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
            <Field label="Type">
              <SimpleSelect
                value={f.vehicle_type}
                onChange={(v) => set("vehicle_type", v)}
                options={[
                  { value: "scooter", label: "Scooter" },
                  { value: "motorcycle", label: "Motorcycle" },
                ]}
              />
            </Field>
            <Field label="Transmission">
              <SimpleSelect
                value={f.transmission}
                onChange={(v) => set("transmission", v)}
                options={[
                  { value: "automatic", label: "Automatic" },
                  { value: "manual", label: "Manual (geared)" },
                ]}
              />
            </Field>
            <Field label="Engine (cc)" htmlFor="engine_cc" error={errors.engine_cc}>
              <Input {...text("engine_cc")} inputMode="numeric" type="number" min={1} />
            </Field>
            <Field label="Fuel type" htmlFor="fuel_type">
              <Input {...text("fuel_type")} />
            </Field>
            <Field label="Seats" htmlFor="seats" error={errors.seats}>
              <Input {...text("seats")} type="number" min={1} max={3} />
            </Field>
            <Field label="Helmets included" htmlFor="helmets_included" error={errors.helmets_included}>
              <Input {...text("helmets_included")} type="number" min={0} max={2} />
            </Field>
            <Field label="Mileage (km/l)" htmlFor="mileage_kmpl">
              <Input {...text("mileage_kmpl")} type="number" step="0.1" min={0} />
            </Field>
            <Field label="Fuel capacity (l)" htmlFor="fuel_capacity_l">
              <Input {...text("fuel_capacity_l")} type="number" step="0.1" min={0} />
            </Field>
            <Field label="Top speed (km/h)" htmlFor="top_speed_kmph">
              <Input {...text("top_speed_kmph")} type="number" min={1} />
            </Field>
            <Field label="Weight (kg)" htmlFor="weight_kg">
              <Input {...text("weight_kg")} type="number" min={1} />
            </Field>
          </div>
        </Panel>

        <Panel title="Rates & deposit" description="Base prices. Dynamic Pricing rules and calendar prices are applied on top of the daily rate.">
          <div className="grid gap-4 grid-cols-2 lg:grid-cols-3">
            <Field label="Base daily rate (₹)" htmlFor="base_daily_rate" error={errors.base_daily_rate}>
              <Input {...text("base_daily_rate")} type="number" min={1} required />
            </Field>
            <Field label="Hourly rate (₹)" htmlFor="hourly_rate" hint="Used for hourly partial days">
              <Input {...text("hourly_rate")} type="number" min={0} />
            </Field>
            <Field label="Security deposit (₹)" htmlFor="security_deposit" error={errors.security_deposit} hint="Refundable, collected at pickup">
              <Input {...text("security_deposit")} type="number" min={0} />
            </Field>
            <Field label="Weekly package (₹)" htmlFor="weekly_rate" hint="Price for 7 days, optional">
              <Input {...text("weekly_rate")} type="number" min={0} />
            </Field>
            <Field label="Monthly package (₹)" htmlFor="monthly_rate" hint="Price for 30 days, optional">
              <Input {...text("monthly_rate")} type="number" min={0} />
            </Field>
            <Field label="Minimum rental (hours)" htmlFor="min_rental_hours" hint="Blank = business default">
              <Input {...text("min_rental_hours")} type="number" min={1} />
            </Field>
          </div>
        </Panel>

        <Panel title="Visibility">
          <div className="flex flex-wrap items-center gap-6">
            <label className="flex items-center gap-2 text-sm">
              <Switch checked={f.is_published} onCheckedChange={(c) => set("is_published", c)} /> Published on website
            </label>
            <label className="flex items-center gap-2 text-sm">
              <Switch checked={f.is_featured} onCheckedChange={(c) => set("is_featured", c)} /> Featured
            </label>
            <Field label="Display order" htmlFor="display_order" className="w-32">
              <Input {...text("display_order")} type="number" min={0} />
            </Field>
          </div>
        </Panel>
      </fieldset>

      {canEdit && (
        <div className="sticky bottom-3 z-10 flex justify-end">
          <div className="flex items-center gap-2 rounded-xl border bg-card/95 p-2 shadow-lg backdrop-blur">
            <p className="hidden px-2 text-xs text-muted-foreground sm:block">Price changes apply to new quotations only.</p>
            <SubmitButton type="submit" pending={pending}>
              {vehicle ? "Save changes" : "Create vehicle"}
            </SubmitButton>
          </div>
        </div>
      )}
    </form>
  );
}
