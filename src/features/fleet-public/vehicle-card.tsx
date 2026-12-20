import Link from "next/link";
import { ArrowUpRight, Cog, Gauge, HardHat, Users } from "lucide-react";
import { SmartImage } from "@/components/shared/smart-image";
import { buttonVariants } from "@/components/ui/button";
import { Tilt } from "@/components/site/motion";
import { formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { VehicleListItem } from "@/features/site/queries";
import { availabilityText, isOptimizable, rateHint } from "./lib";

const DOT = { ok: "bg-emerald-500", low: "bg-gold", none: "bg-coral" } as const;

/**
 * Premium fleet card. Works in Server and Client Components.
 * `query` is appended to detail/booking links so chosen dates carry over.
 */
export function VehicleCard({
  vehicle: v,
  query = "",
  periodBadge,
  footerSlot,
  priority,
  className,
}: {
  vehicle: VehicleListItem;
  query?: string;
  periodBadge?: React.ReactNode;
  footerSlot?: React.ReactNode;
  priority?: boolean;
  className?: string;
}) {
  const img = v.images[0];
  const avail = availabilityText(v.available_now, v.total_units);
  const hint = rateHint(v.today_category);
  return (
    <Tilt max={6} className={cn("h-full", className)}>
      <article className="group relative flex h-full flex-col overflow-hidden rounded-[1.75rem] border bg-card shadow-[0_1px_0_var(--border),0_18px_40px_-28px_rgb(32_42_38/0.45)] transition-shadow duration-500 hover:shadow-[0_1px_0_var(--border),0_30px_60px_-30px_rgb(32_42_38/0.55)]">
        <div className="relative aspect-[4/3] overflow-hidden bg-sand-deep dark:bg-muted">
          <SmartImage
            src={img?.url}
            alt={img?.alt || v.name}
            label={v.name}
            fill
            priority={priority}
            unoptimized={!isOptimizable(img?.url)}
            sizes="(min-width: 1280px) 400px, (min-width: 768px) 45vw, 92vw"
            className="transition-transform duration-[1.2s] ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.04]"
          />
          <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-3.5">
            <span className="rounded-full bg-background/90 px-3 py-1 text-xs font-semibold capitalize text-foreground shadow-sm backdrop-blur">
              {v.vehicle_type}
            </span>
            {periodBadge ?? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-background/90 px-3 py-1 text-xs font-medium text-foreground shadow-sm backdrop-blur">
                <span className={cn("size-1.5 rounded-full", DOT[avail.tone])} aria-hidden />
                {avail.text}
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-1 flex-col gap-5 p-5 sm:p-6">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="text-xs font-medium tracking-wide text-muted-foreground">{v.brand}</p>
              <h3 className="mt-1 font-display text-2xl leading-tight font-medium">
                <Link href={`/scooters/${v.slug}${query}`} className="outline-none after:absolute after:inset-0 after:z-0 focus-visible:underline">
                  {v.name}
                </Link>
              </h3>
            </div>
            <div className="shrink-0 text-right">
              <p className="font-display text-2xl leading-none font-semibold tabular text-primary">{formatINR(v.today_rate)}</p>
              <p className="mt-1 text-xs text-muted-foreground">per day · today</p>
              {hint && <p className="mt-1 text-[11px] font-semibold text-coral">{hint}</p>}
            </div>
          </div>

          <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 text-sm">
            <Spec icon={Gauge} label="Engine" value={v.engine_cc ? `${v.engine_cc} cc` : "—"} />
            <Spec icon={Cog} label="Gearbox" value={v.transmission === "automatic" ? "Automatic" : "Manual"} />
            <Spec icon={Users} label="Seats" value={`${v.seats} seat${v.seats === 1 ? "" : "s"}`} />
            <Spec icon={HardHat} label="Helmets" value={`${v.helmets_included} included`} />
          </dl>

          {footerSlot && <div className="relative z-10">{footerSlot}</div>}

          <div className="relative z-10 mt-auto flex gap-2 pt-1">
            <Link href={`/scooters/${v.slug}${query}`} className={cn(buttonVariants({ variant: "outline" }), "h-11 flex-1 rounded-full")}>
              View details
            </Link>
            <Link
              href={`/book/${v.slug}${query}`}
              className={cn(buttonVariants(), "h-11 flex-1 rounded-full", v.total_units === 0 && "pointer-events-none opacity-50")}
              aria-disabled={v.total_units === 0}
              tabIndex={v.total_units === 0 ? -1 : undefined}
            >
              Book now <ArrowUpRight className="size-4" />
            </Link>
          </div>
        </div>
      </article>
    </Tilt>
  );
}

function Spec({ icon: Icon, label, value }: { icon: React.ComponentType<{ className?: string }>; label: string; value: string }) {
  return (
    <div className="flex items-center gap-2 text-foreground/85">
      <Icon className="size-4 shrink-0 text-primary/70" />
      <dt className="sr-only">{label}</dt>
      <dd className="truncate">{value}</dd>
    </div>
  );
}
