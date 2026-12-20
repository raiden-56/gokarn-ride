import { Cog, Fuel, Gauge, HardHat, Droplets, Users, Weight, Zap, type LucideIcon } from "lucide-react";
import { formatDateKey, formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Vehicle } from "@/types/db";
import { isPeakCategory, rateHint } from "./lib";

export interface SpecRow {
  key: string;
  label: string;
  value: string;
  icon?: LucideIcon;
}

/** Every spec a customer may compare, in a stable order. Missing values show as "—". */
export function vehicleSpecs(v: Vehicle): SpecRow[] {
  const rows: SpecRow[] = [
    { key: "engine", label: "Engine", value: v.engine_cc ? `${v.engine_cc} cc` : "—", icon: Gauge },
    { key: "transmission", label: "Transmission", value: v.transmission === "automatic" ? "Automatic (gearless)" : "Manual (geared)", icon: Cog },
    { key: "seats", label: "Seats", value: String(v.seats), icon: Users },
    { key: "helmets", label: "Helmets included", value: String(v.helmets_included), icon: HardHat },
    { key: "mileage", label: "Mileage", value: v.mileage_kmpl ? `~${v.mileage_kmpl} km/l` : "—", icon: Droplets },
    { key: "fuel_capacity", label: "Fuel capacity", value: v.fuel_capacity_l ? `${v.fuel_capacity_l} L` : "—", icon: Fuel },
    { key: "top_speed", label: "Top speed", value: v.top_speed_kmph ? `${v.top_speed_kmph} km/h` : "—", icon: Zap },
    { key: "weight", label: "Weight", value: v.weight_kg ? `${v.weight_kg} kg` : "—", icon: Weight },
    { key: "fuel_type", label: "Fuel", value: v.fuel_type ? v.fuel_type.charAt(0).toUpperCase() + v.fuel_type.slice(1) : "—", icon: Fuel },
  ];
  for (const [k, val] of Object.entries(v.specs ?? {})) {
    if (val) rows.push({ key: `spec:${k}`, label: k.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase()), value: String(val) });
  }
  return rows;
}

export function SpecGrid({ vehicle }: { vehicle: Vehicle }) {
  return (
    <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-[1.5rem] border bg-border sm:grid-cols-3">
      {vehicleSpecs(vehicle).map((s) => (
        <div key={s.key} className="flex flex-col gap-1.5 bg-card p-4 sm:p-5">
          <dt className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            {s.icon && <s.icon className="size-3.5 text-primary/70" aria-hidden />}
            {s.label}
          </dt>
          <dd className="font-display text-lg leading-tight font-medium">{s.value}</dd>
        </div>
      ))}
    </dl>
  );
}

export interface UpcomingRate {
  date: string;
  rate: number;
  category: string;
  label: string | null;
}

/** 14-day live rate strip; weekend/festival days are highlighted. */
export function RateStrip({ rates, today }: { rates: UpcomingRate[]; today: string }) {
  if (rates.length === 0) return null;
  return (
    <div>
      <ul className="no-scrollbar relative -mx-1 flex snap-x gap-2 overflow-x-auto px-1 pb-1" aria-label="Daily rates for the next two weeks">
        {rates.map((r) => {
          const peak = isPeakCategory(r.category);
          const hint = rateHint(r.category);
          return (
            <li
              key={r.date}
              className={cn(
                "flex w-[5.5rem] shrink-0 snap-start flex-col items-center gap-1 rounded-2xl border px-2 py-3 text-center",
                peak ? "border-coral/40 bg-coral/8" : "bg-card",
                r.date === today && "ring-2 ring-primary/40",
              )}
              title={r.label || hint || undefined}
            >
              <span className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
                {r.date === today ? "Today" : formatDateKey(r.date, { weekday: "short" })}
              </span>
              <span className="text-xs text-muted-foreground">{formatDateKey(r.date, { day: "numeric", month: "short" })}</span>
              <span className={cn("font-display text-base font-semibold tabular", peak ? "text-coral" : "text-foreground")}>{formatINR(r.rate)}</span>
              <span className="sr-only">{hint ?? "Standard rate"}</span>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2 rounded-full bg-coral" aria-hidden /> Weekend / festival / peak rate
        </span>
        <span>Rates are set by our team and may change for dates not yet booked.</span>
      </p>
    </div>
  );
}
