import Link from "next/link";
import { ArrowUpRight, Cog, Gauge, HardHat } from "lucide-react";
import { SmartImage } from "@/components/shared/smart-image";
import { Reveal, Tilt } from "@/components/site/motion";
import { formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { VehicleListItem } from "@/features/site/queries";
import { availabilityText, isOptimizable, rateHint } from "@/features/fleet-public/lib";

const DOT = { ok: "bg-emerald-400", low: "bg-gold", none: "bg-coral" } as const;

/**
 * Bento-style fleet showcase: one hero vehicle, the rest as photo tiles.
 * All prices are today's live rates computed on the server.
 */
export function FleetShowcase({ vehicles }: { vehicles: VehicleListItem[] }) {
  if (vehicles.length === 0) return null;
  const [lead, ...rest] = vehicles;
  const tiles = rest.slice(0, 4);
  return (
    <div className="mt-12 grid gap-4 sm:grid-cols-2 sm:gap-5 lg:mt-16 lg:grid-cols-4 lg:grid-rows-2">
      <Reveal className="sm:col-span-2 lg:row-span-2">
        <LeadCard vehicle={lead} />
      </Reveal>
      {/* Phones: a swipeable row. From sm up the wrapper dissolves into the grid. */}
      <div className="-mx-5 flex snap-x snap-mandatory gap-4 overflow-x-auto px-5 pb-1 [scrollbar-width:none] sm:contents">
        {tiles.map((v, i) => (
          <Reveal key={v.id} delay={0.08 * (i + 1)} className="w-[76%] shrink-0 snap-start sm:w-auto">
            <TileCard vehicle={v} />
          </Reveal>
        ))}
      </div>
    </div>
  );
}

function LeadCard({ vehicle: v }: { vehicle: VehicleListItem }) {
  const img = v.images[0];
  const avail = availabilityText(v.available_now, v.total_units);
  const hint = rateHint(v.today_category);
  return (
    <Tilt max={4} className="h-full">
      <article className="group relative isolate flex h-full min-h-[30rem] flex-col justify-end overflow-hidden rounded-[2rem] bg-ink text-sand lg:min-h-[40rem]">
        <SmartImage
          src={img?.url}
          alt={img?.alt || v.name}
          label={v.name}
          fill
          unoptimized={!isOptimizable(img?.url)}
          sizes="(min-width: 1024px) 50vw, 100vw"
          className="-z-10 transition-transform duration-[1.6s] ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-105"
        />
        <div className="absolute inset-0 -z-10 bg-[linear-gradient(180deg,rgb(17_23_20/0.15)_0%,rgb(17_23_20/0)_35%,rgb(17_23_20/0.85)_100%)]" />

        <div className="absolute inset-x-0 top-0 flex items-start justify-between p-5 sm:p-7">
          <span className="rounded-full bg-gold px-3 py-1 text-xs font-semibold text-ink">Featured ride</span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-ink/60 px-3 py-1 text-xs font-medium backdrop-blur">
            <span className={cn("size-1.5 rounded-full", DOT[avail.tone])} aria-hidden />
            {avail.text}
          </span>
        </div>

        <div className="p-5 sm:p-8">
          <p className="text-sm text-sand/70">{v.brand}</p>
          <h3 className="mt-1 font-display text-[clamp(2.2rem,4.5vw,3.6rem)] leading-[0.95] font-medium tracking-tight">
            <Link href={`/scooters/${v.slug}`} className="outline-none after:absolute after:inset-0 focus-visible:underline">
              {v.name}
            </Link>
          </h3>
          <div className="mt-6 flex flex-wrap items-end justify-between gap-5">
            <ul className="flex flex-wrap gap-2 text-xs">
              {v.engine_cc ? <Chip icon={Gauge}>{v.engine_cc} cc</Chip> : null}
              <Chip icon={Cog}>{v.transmission === "automatic" ? "Automatic" : "Manual"}</Chip>
              <Chip icon={HardHat}>
                {v.helmets_included} helmet{v.helmets_included === 1 ? "" : "s"}
              </Chip>
            </ul>
            <div className="flex items-end gap-4">
              <div className="text-right">
                <p className="font-display text-4xl leading-none font-semibold tabular">{formatINR(v.today_rate)}</p>
                <p className="mt-1 text-xs text-sand/70">per day today{hint ? ` · ${hint}` : ""}</p>
              </div>
              <Link
                href={`/book/${v.slug}`}
                className="relative z-10 flex size-14 items-center justify-center rounded-full bg-sand text-ink transition-transform duration-500 group-hover:rotate-45 focus-visible:ring-3 focus-visible:ring-gold"
                aria-label={`Book the ${v.name}`}
              >
                <ArrowUpRight className="size-6" />
              </Link>
            </div>
          </div>
        </div>
      </article>
    </Tilt>
  );
}

function TileCard({ vehicle: v }: { vehicle: VehicleListItem }) {
  const img = v.images[0];
  const avail = availabilityText(v.available_now, v.total_units);
  return (
    <article className="group relative flex h-full flex-col overflow-hidden rounded-[1.75rem] lg:min-h-[19rem] border bg-card transition-shadow duration-500 hover:shadow-[0_30px_60px_-34px_rgb(32_42_38/0.55)]">
      <div className="relative h-44 shrink-0 overflow-hidden bg-sand-deep lg:h-auto lg:flex-1">
        <SmartImage
          src={img?.url}
          alt={img?.alt || v.name}
          label={v.name}
          fill
          unoptimized={!isOptimizable(img?.url)}
          sizes="(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 100vw"
          className="transition-transform duration-[1.4s] ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.06]"
        />
        <span className="absolute top-3 left-3 inline-flex items-center gap-1.5 rounded-full bg-background/90 px-2.5 py-1 text-[11px] font-medium shadow-sm backdrop-blur">
          <span className={cn("size-1.5 rounded-full", DOT[avail.tone])} aria-hidden />
          {avail.tone === "ok" ? "Available" : avail.text}
        </span>
      </div>
      <div className="flex items-end justify-between gap-3 p-4 sm:p-5">
        <div className="min-w-0">
          <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
            {v.vehicle_type} · {v.transmission === "automatic" ? "auto" : "manual"}
            {v.engine_cc ? ` · ${v.engine_cc}cc` : ""}
          </p>
          <h3 className="mt-1 truncate font-display text-xl leading-tight font-medium">
            <Link href={`/scooters/${v.slug}`} className="outline-none after:absolute after:inset-0 focus-visible:underline">
              {v.name}
            </Link>
          </h3>
        </div>
        <div className="shrink-0 text-right">
          <p className="font-display text-xl leading-none font-semibold text-primary tabular">{formatINR(v.today_rate)}</p>
          <p className="mt-1 text-[11px] text-muted-foreground">/ day today</p>
        </div>
      </div>
      <span
        className="pointer-events-none absolute top-3 right-3 flex size-10 items-center justify-center rounded-full bg-primary text-primary-foreground opacity-0 shadow-lg transition-all duration-500 group-hover:rotate-45 group-hover:opacity-100"
        aria-hidden
      >
        <ArrowUpRight className="size-4" />
      </span>
    </article>
  );
}

function Chip({ icon: Icon, children }: { icon: React.ComponentType<{ className?: string }>; children: React.ReactNode }) {
  return (
    <li className="inline-flex items-center gap-1.5 rounded-full border border-sand/25 bg-sand/10 px-3 py-1.5 backdrop-blur">
      <Icon className="size-3.5" />
      {children}
    </li>
  );
}
