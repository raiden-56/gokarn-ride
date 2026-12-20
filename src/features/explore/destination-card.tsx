import Link from "next/link";
import { ArrowUpRight, Clock, Navigation, Sun } from "lucide-react";
import { SmartImage } from "@/components/shared/smart-image";
import { cn } from "@/lib/utils";
import type { Destination } from "@/types/db";
import { AccessBadge } from "./editorial";
import { accessMeta, formatKm } from "./access";

export function DestinationCard({ d, index, featured, className }: { d: Destination; index?: number; featured?: boolean; className?: string }) {
  const meta = accessMeta(d.access_type);
  return (
    <article className={cn("group relative flex h-full flex-col overflow-hidden rounded-[1.75rem] border bg-card transition-shadow duration-500 hover:shadow-[0_24px_60px_-30px_rgba(15,75,62,0.45)]", className)}>
      <div className={cn("relative overflow-hidden", featured ? "aspect-[4/3] lg:aspect-[16/11]" : "aspect-[4/3]")}>
        <SmartImage
          src={d.hero_image_url}
          alt={d.name}
          label={d.name}
          fill
          sizes={featured ? "(min-width: 1024px) 50vw, 100vw" : "(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"}
          className="transition-transform duration-[1.2s] ease-out group-hover:scale-[1.04]"
        />
        <div aria-hidden className="absolute inset-0 bg-linear-to-t from-black/45 via-transparent to-transparent" />
        {index !== undefined && (
          <span className="absolute top-4 left-4 font-display text-sm font-medium text-sand/90 tabular">No. {String(index + 1).padStart(2, "0")}</span>
        )}
        <div className="absolute right-4 bottom-4 left-4 flex flex-wrap items-center gap-2">
          <AccessBadge type={d.access_type} className="bg-background/95 backdrop-blur" />
          {!meta.scooter && <span className="rounded-full bg-black/55 px-2.5 py-1 text-xs font-medium text-sand">Not by scooter</span>}
        </div>
      </div>
      <div className="flex flex-1 flex-col p-5 sm:p-6">
        <p className="text-xs font-semibold tracking-[0.16em] text-muted-foreground uppercase">{d.category}</p>
        <h3 className={cn("mt-1.5 font-display leading-tight font-medium text-balance", featured ? "text-3xl sm:text-4xl" : "text-2xl")}>
          <Link href={`/explore/${d.slug}`} className="after:absolute after:inset-0 focus-visible:outline-none">
            {d.name}
          </Link>
        </h3>
        {d.tagline && <p className="mt-2 text-muted-foreground text-pretty">{d.tagline}</p>}
        <dl className="mt-5 grid grid-cols-3 gap-3 border-t pt-4 text-xs">
          <div>
            <dt className="flex items-center gap-1 text-muted-foreground"><Navigation className="size-3" aria-hidden />Distance</dt>
            <dd className="mt-1 font-medium tabular">{formatKm(d.distance_km) ?? "—"}</dd>
          </div>
          <div>
            <dt className="flex items-center gap-1 text-muted-foreground"><Clock className="size-3" aria-hidden />Travel</dt>
            <dd className="mt-1 font-medium">{d.travel_time || "—"}</dd>
          </div>
          <div>
            <dt className="flex items-center gap-1 text-muted-foreground"><Sun className="size-3" aria-hidden />Best time</dt>
            <dd className="mt-1 line-clamp-2 font-medium">{d.best_time?.split(/[;,]/)[0] || "—"}</dd>
          </div>
        </dl>
        <span className="mt-auto inline-flex items-center gap-1 pt-5 text-sm font-semibold text-primary">
          Read the guide <ArrowUpRight className="size-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden />
        </span>
      </div>
    </article>
  );
}
