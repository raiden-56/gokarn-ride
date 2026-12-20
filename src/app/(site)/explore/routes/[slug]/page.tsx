import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowUpRight, Lightbulb, Map as MapIcon, Route as RouteIcon, Timer } from "lucide-react";
import { getDestinations, getRoute, getRoutes } from "@/features/site/queries";
import { Reveal } from "@/components/site/motion";
import { SmartImage } from "@/components/shared/smart-image";
import { PageIntro, RentCta, AccessBadge } from "@/features/explore/editorial";
import { ACCESS_GROUP_META, accessMeta, formatKm, ROUTE_DURATION } from "@/features/explore/access";
import { RouteCard } from "@/features/explore/route-card";
import { cn } from "@/lib/utils";

export const revalidate = 60;

export async function generateStaticParams() {
  const routes = await getRoutes();
  return routes.map((r) => ({ slug: r.slug }));
}

export async function generateMetadata({ params }: PageProps<"/explore/routes/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const r = await getRoute(slug);
  if (!r) return { title: "Itinerary not found" };
  const description = `${ROUTE_DURATION[r.duration].label} around Gokarna by scooter: ${r.summary}`;
  return {
    title: `${r.title} — Gokarna scooter itinerary`,
    description,
    alternates: { canonical: `/explore/routes/${r.slug}` },
    openGraph: { title: r.title, description, url: `/explore/routes/${r.slug}` },
  };
}

export default async function RoutePage({ params }: PageProps<"/explore/routes/[slug]">) {
  const { slug } = await params;
  const [route, destinations, routes] = await Promise.all([getRoute(slug), getDestinations(), getRoutes()]);
  if (!route) notFound();

  const bySlug = new Map(destinations.map((d) => [d.slug, d]));
  const stops = route.stops ?? [];
  const onFoot = stops.filter((s) => !accessMeta(s.access).scooter).length;
  const others = routes.filter((r) => r.slug !== route.slug).slice(0, 2);

  return (
    <>
      <PageIntro eyebrow={`${ROUTE_DURATION[route.duration].label} · Suggested route`} title={route.title} lead={route.summary}>
        <Reveal delay={0.25}>
          <dl className="mt-10 grid max-w-3xl grid-cols-3 gap-4 border-y py-5">
            <div>
              <dt className="flex items-center gap-1.5 text-xs text-muted-foreground"><Timer className="size-3.5" aria-hidden /> Duration</dt>
              <dd className="mt-1 font-display text-xl sm:text-2xl">{ROUTE_DURATION[route.duration].short}</dd>
            </div>
            <div>
              <dt className="flex items-center gap-1.5 text-xs text-muted-foreground"><RouteIcon className="size-3.5" aria-hidden /> Total riding</dt>
              <dd className="mt-1 font-display text-xl tabular sm:text-2xl">{formatKm(route.total_distance_km) ?? "—"}</dd>
            </div>
            <div>
              <dt className="flex items-center gap-1.5 text-xs text-muted-foreground"><MapIcon className="size-3.5" aria-hidden /> Stops</dt>
              <dd className="mt-1 font-display text-xl tabular sm:text-2xl">{stops.length}</dd>
            </div>
          </dl>
        </Reveal>
      </PageIntro>

      <div className="container-page grid gap-14 pb-10 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:gap-16">
        <section aria-labelledby="timeline">
          <h2 id="timeline" className="sr-only">Itinerary timeline</h2>
          {onFoot > 0 && (
            <p className="mb-8 rounded-2xl border border-coral/40 bg-coral/[0.07] px-5 py-4 text-sm">
              <b className="font-semibold">Heads up:</b> {onFoot} stop{onFoot > 1 ? "s are" : " is"} not reachable by scooter. Park at the last road point and continue on foot or by boat — the scooter waits for you.
            </p>
          )}
          <ol className="relative">
            {stops.map((s, i) => {
              const d = bySlug.get(s.destination_slug);
              const meta = accessMeta(s.access);
              const last = i === stops.length - 1;
              return (
                <Reveal as="li" key={i} delay={Math.min(i, 4) * 0.05} className="relative grid grid-cols-[4.5rem_1fr] gap-4 pb-10 sm:grid-cols-[6.5rem_1fr] sm:gap-6">
                  <div className="pt-1 text-right">
                    <span className="block font-display text-base leading-tight tabular sm:text-lg">{s.time}</span>
                  </div>
                  <div className="relative pl-8">
                    {!last && (
                      <span
                        aria-hidden
                        className={cn("absolute top-6 bottom-[-2.5rem] left-[9px] w-0.5", meta.scooter ? "bg-primary/25" : "border-l-2 border-dashed border-coral/50 bg-transparent")}
                      />
                    )}
                    <span
                      aria-hidden
                      className="absolute top-1 left-0 flex size-5 items-center justify-center rounded-full ring-4 ring-background"
                      style={{ backgroundColor: ACCESS_GROUP_META[meta.group].pin }}
                    >
                      <span className="size-1.5 rounded-full bg-white" />
                    </span>
                    <div className="overflow-hidden rounded-2xl border bg-card">
                      {d?.hero_image_url && (
                        <div className="relative aspect-[16/7]">
                          <SmartImage src={d.hero_image_url} alt={d.name} fill sizes="(min-width: 1024px) 50vw, 100vw" />
                        </div>
                      )}
                      <div className="p-5">
                        <div className="flex flex-wrap items-center gap-2">
                          <AccessBadge type={s.access} />
                          {d && <span className="text-xs text-muted-foreground">{d.name}</span>}
                        </div>
                        <h3 className="mt-3 font-display text-xl leading-tight font-medium sm:text-2xl">{s.title}</h3>
                        {s.note && <p className="mt-2 text-muted-foreground">{s.note}</p>}
                        {!meta.scooter && <p className="mt-2 text-sm font-medium text-[#a8471d] dark:text-coral">{meta.label} — not by scooter.</p>}
                        {d && (
                          <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm font-semibold">
                            <Link href={`/explore/${d.slug}`} className="inline-flex items-center gap-1 text-primary underline-offset-4 hover:underline">
                              About {d.name} <ArrowUpRight className="size-3.5" aria-hidden />
                            </Link>
                            {d.map_url && (
                              <a href={d.map_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
                                <MapIcon className="size-3.5" aria-hidden /> Google Maps
                              </a>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </Reveal>
              );
            })}
          </ol>
        </section>

        <aside className="space-y-6 lg:sticky lg:top-28 lg:self-start">
          {(route.tips ?? []).length > 0 && (
            <Reveal>
              <div className="rounded-[1.75rem] border bg-card p-6 sm:p-7">
                <h2 className="flex items-center gap-2 font-display text-xl font-medium"><Lightbulb className="size-5 text-gold" aria-hidden /> Rider tips</h2>
                <ul className="mt-4 space-y-3">
                  {route.tips.map((t) => (
                    <li key={t} className="flex gap-3 text-sm">
                      <span className="mt-2 size-1.5 shrink-0 rounded-full bg-primary" aria-hidden />
                      {t}
                    </li>
                  ))}
                </ul>
              </div>
            </Reveal>
          )}
          <Reveal delay={0.05}>
            <div className="rounded-[1.75rem] border bg-card p-6 text-sm text-muted-foreground sm:p-7">
              <p className="font-semibold text-foreground">Times are a guide, not a schedule.</p>
              <p className="mt-2">Ride in daylight, wear your helmet on every leg, and check tides and sea conditions before the coastal trail. Distances are approximate.</p>
              <Link href="/explore#routes" className="mt-4 inline-flex items-center gap-1.5 font-semibold text-primary">
                <ArrowLeft className="size-4" aria-hidden /> All itineraries
              </Link>
            </div>
          </Reveal>
        </aside>
      </div>

      {others.length > 0 && (
        <section className="container-page border-t pt-14">
          <h2 className="font-display text-2xl font-medium sm:text-3xl">More routes</h2>
          <ul className="mt-6 grid gap-6 md:grid-cols-2">
            {others.map((r) => (
              <li key={r.id}><RouteCard route={r} /></li>
            ))}
          </ul>
        </section>
      )}

      <RentCta title="Want to ride this route? Rent your scooter today." />
    </>
  );
}
