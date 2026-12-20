import Link from "next/link";
import { ArrowUpRight, Route as RouteIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import type { SightseeingRoute } from "@/types/db";
import { ACCESS_GROUP_META, accessMeta, formatKm, ROUTE_DURATION } from "./access";

const DURATION_ACCENT: Record<SightseeingRoute["duration"], string> = {
  half_day: "from-gold/25",
  one_day: "from-primary/20",
  two_day: "from-coral/20",
};

export function RouteCard({ route, className }: { route: SightseeingRoute; className?: string }) {
  const stops = route.stops ?? [];
  const noRoadStops = stops.filter((s) => !accessMeta(s.access).scooter).length;
  return (
    <article
      className={cn(
        "group relative flex h-full flex-col overflow-hidden rounded-[1.75rem] border bg-card bg-linear-to-b to-transparent to-45% p-6 transition-shadow duration-500 hover:shadow-[0_24px_60px_-30px_rgba(15,75,62,0.45)] sm:p-7",
        DURATION_ACCENT[route.duration],
        className,
      )}
    >
      <div className="flex items-center justify-between gap-3">
        <span className="rounded-full bg-background/80 px-3 py-1 text-xs font-semibold ring-1 ring-border">{ROUTE_DURATION[route.duration].short}</span>
        <span className="flex items-center gap-1.5 text-xs text-muted-foreground tabular">
          <RouteIcon className="size-3.5" aria-hidden />
          {formatKm(route.total_distance_km) ?? "—"} · {stops.length} stops
        </span>
      </div>
      <h3 className="mt-5 font-display text-2xl leading-tight font-medium text-balance sm:text-[1.7rem]">
        <Link href={`/explore/routes/${route.slug}`} className="after:absolute after:inset-0 focus-visible:outline-none">
          {route.title}
        </Link>
      </h3>
      <p className="mt-3 text-sm text-muted-foreground text-pretty">{route.summary}</p>
      <ol className="mt-6 space-y-2.5 border-l border-dashed border-foreground/20 pl-4">
        {stops.slice(0, 6).map((s, i) => {
          const meta = accessMeta(s.access);
          return (
            <li key={i} className="relative text-sm">
              <span
                aria-hidden
                className="absolute top-1.5 -left-[21px] size-2.5 rounded-full ring-2 ring-card"
                style={{ backgroundColor: ACCESS_GROUP_META[meta.group].pin }}
              />
              <span className="mr-2 text-xs text-muted-foreground tabular">{s.time}</span>
              {s.title}
              {!meta.scooter && <span className="ml-1.5 text-xs font-medium text-[#a8471d] dark:text-coral">· on foot / boat</span>}
            </li>
          );
        })}
      </ol>
      {noRoadStops > 0 && (
        <p className="mt-4 text-xs text-muted-foreground">Includes {noRoadStops} stop{noRoadStops > 1 ? "s" : ""} with no road — the scooter waits at the trailhead.</p>
      )}
      <span className="mt-auto inline-flex items-center gap-1 pt-6 text-sm font-semibold text-primary">
        See the itinerary <ArrowUpRight className="size-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden />
      </span>
    </article>
  );
}
