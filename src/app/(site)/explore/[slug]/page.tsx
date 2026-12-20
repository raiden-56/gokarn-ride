import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft, ArrowRight, ArrowUpRight, Bike, Clock, Compass, IndianRupee, Map as MapIcon, Navigation, ParkingSquare, ShieldAlert, Sun,
} from "lucide-react";
import { getDestination, getDestinations } from "@/features/site/queries";
import { SmartImage } from "@/components/shared/smart-image";
import { Reveal } from "@/components/site/motion";
import { buttonVariants } from "@/components/ui/button";
import { DarkHero } from "@/features/explore/dark-hero";
import { AccessBadge, AccessIcon, Fact, Paragraphs, RentCta } from "@/features/explore/editorial";
import { accessMeta, formatKm, gettingThereVerdict } from "@/features/explore/access";
import { cn } from "@/lib/utils";
import { creditLineFor } from "@/features/explore/credits";

export const revalidate = 60;

export async function generateStaticParams() {
  const destinations = await getDestinations();
  return destinations.map((d) => ({ slug: d.slug }));
}

export async function generateMetadata({ params }: PageProps<"/explore/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const d = await getDestination(slug);
  if (!d) return { title: "Destination not found" };
  const meta = accessMeta(d.access_type);
  const description = `${d.summary || d.tagline} ${meta.scooter ? "" : "Not reachable by scooter — "}${meta.typeLabel}. ${d.distance_km ? `About ${formatKm(d.distance_km)} from Gokarna town.` : ""}`.trim();
  return {
    title: `${d.name} — Gokarna guide`,
    description,
    alternates: { canonical: `/explore/${d.slug}` },
    openGraph: {
      title: `${d.name} · Explore Gokarna`,
      description,
      url: `/explore/${d.slug}`,
      ...(d.hero_image_url ? { images: [{ url: d.hero_image_url, alt: d.name }] } : {}),
    },
  };
}

export default async function DestinationPage({ params }: PageProps<"/explore/[slug]">) {
  const { slug } = await params;
  const [d, all] = await Promise.all([getDestination(slug), getDestinations()]);
  if (!d) notFound();

  const meta = accessMeta(d.access_type);
  const verdict = gettingThereVerdict(d.access_type, d.name);
  const idx = all.findIndex((x) => x.slug === d.slug);
  const prev = idx > 0 ? all[idx - 1] : null;
  const next = idx >= 0 && idx < all.length - 1 ? all[idx + 1] : null;
  const images = [...(d.images ?? [])].sort((a, b) => a.sort_order - b.sort_order);
  const nearbyLinks = (d.nearby ?? []).map((label) => {
    const clean = label.replace(/\s*\(.*\)\s*$/, "").trim().toLowerCase();
    const match = all.find((x) => x.name.toLowerCase() === clean);
    return { label, href: match ? `/explore/${match.slug}` : null, access: match?.access_type };
  });

  const verdictTone =
    meta.group === "road"
      ? "border-primary/30 bg-primary/[0.06]"
      : meta.group === "mixed"
        ? "border-gold/50 bg-gold/[0.08]"
        : "border-coral/40 bg-coral/[0.07]";

  return (
    <>
      <DarkHero
        image={d.hero_image_url}
        alt={d.name}
        eyebrow={<Link href="/explore" className="hover:text-sand">Explore Gokarna</Link>}
        title={d.name}
        lead={d.tagline || d.summary}
        credit={d.hero_image_credit || (await creditLineFor(d.hero_image_url))}
        tall={false}
      >
        <Reveal delay={0.3}>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <AccessBadge type={d.access_type} long className="bg-sand/95 py-1.5 text-sm" />
            {d.distance_km !== null && <span className="rounded-full border border-sand/30 px-3 py-1.5 text-sm text-sand/90 tabular">{formatKm(d.distance_km)} from town</span>}
            {d.travel_time && <span className="rounded-full border border-sand/30 px-3 py-1.5 text-sm text-sand/90">{d.travel_time}</span>}
          </div>
        </Reveal>
      </DarkHero>

      <div className="container-page grid gap-12 py-16 sm:py-24 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:gap-16">
        <div className="min-w-0">
          <Reveal>
            <p className="eyebrow">{d.category}</p>
            {d.summary && <p className="mt-4 font-display text-2xl leading-snug text-balance sm:text-3xl">{d.summary}</p>}
          </Reveal>
          <Reveal delay={0.05}>
            <Paragraphs text={d.description} className="mt-8 text-lg leading-relaxed text-muted-foreground" />
          </Reveal>

          {(d.highlights ?? []).length > 0 && (
            <Reveal className="mt-12">
              <h2 className="font-display text-2xl font-medium">Highlights</h2>
              <ul className="mt-5 grid gap-3 sm:grid-cols-2">
                {(d.highlights ?? []).map((h) => (
                  <li key={h} className="flex items-center gap-3 rounded-2xl border bg-card px-4 py-3.5">
                    <span className="size-2 rounded-full bg-gold" aria-hidden />
                    {h}
                  </li>
                ))}
              </ul>
            </Reveal>
          )}

          {/* getting there */}
          <Reveal className="mt-12">
            <section aria-labelledby="getting-there" className={cn("rounded-[1.75rem] border p-6 sm:p-8", verdictTone)}>
              <p className="eyebrow">Getting there</p>
              <h2 id="getting-there" className="mt-3 flex items-start gap-3 font-display text-2xl leading-tight font-medium sm:text-3xl">
                <AccessIcon type={d.access_type} className="mt-1 size-6 shrink-0" />
                {verdict.title}
              </h2>
              <p className="mt-3 text-muted-foreground">{verdict.body}</p>
              {d.access_notes && <p className="mt-4 text-pretty">{d.access_notes}</p>}
              {!meta.scooter && (
                <p className="mt-4 flex gap-2 rounded-xl bg-background/70 px-4 py-3 text-sm font-medium">
                  <Bike className="mt-0.5 size-4 shrink-0" aria-hidden />
                  Your scooter stays parked at the nearest road point. Don&apos;t try to ride trails or beaches — it&apos;s unsafe and not covered by the rental terms.
                </p>
              )}
              <div className="mt-6 flex flex-wrap gap-3">
                {d.map_url && (
                  <a href={d.map_url} target="_blank" rel="noreferrer" className={cn(buttonVariants({ size: "lg" }), "h-11 rounded-full px-5")}>
                    <MapIcon className="size-4" aria-hidden /> Open in Google Maps
                  </a>
                )}
                <Link href="/scooters" className={cn(buttonVariants({ variant: "outline", size: "lg" }), "h-11 rounded-full px-5")}>
                  Rent a scooter for this ride
                </Link>
              </div>
            </section>
          </Reveal>

          {images.length > 0 && (
            <Reveal className="mt-12">
              <h2 className="font-display text-2xl font-medium">More photos</h2>
              <ul className="mt-5 grid gap-4 sm:grid-cols-2">
                {images.map((img) => (
                  <li key={img.id}>
                    <figure>
                      <div className="relative aspect-[4/3] overflow-hidden rounded-2xl">
                        <SmartImage src={img.url} alt={img.alt || d.name} label={d.name} fill sizes="(min-width: 640px) 40vw, 100vw" />
                      </div>
                      {(img.alt || img.credit) && (
                        <figcaption className="mt-2 text-xs text-muted-foreground">
                          {img.alt}
                          {img.credit && <span className="block opacity-80">{img.credit}</span>}
                        </figcaption>
                      )}
                    </figure>
                  </li>
                ))}
              </ul>
            </Reveal>
          )}
        </div>

        {/* facts panel */}
        <aside className="lg:sticky lg:top-28 lg:self-start">
          <Reveal>
            <div className="rounded-[1.75rem] border bg-card p-6 sm:p-7">
              <h2 className="font-display text-xl font-medium">At a glance</h2>
              <dl className="mt-3 divide-y">
                <Fact icon={Navigation} label="Approx. distance">{formatKm(d.distance_km) ? `${formatKm(d.distance_km)} from Gokarna town` : "—"}</Fact>
                <Fact icon={Clock} label="Travel time">{d.travel_time || "—"}</Fact>
                <Fact icon={Sun} label="Best time to visit">{d.best_time || "—"}</Fact>
                <Fact icon={Compass} label="Access">
                  <span className="font-medium">{meta.typeLabel}</span>
                  {!meta.scooter && <span className="block text-[#a8471d] dark:text-coral">Not reachable by scooter</span>}
                </Fact>
                {d.parking_info && <Fact icon={ParkingSquare} label="Parking">{d.parking_info}</Fact>}
                {d.entry_fee && <Fact icon={IndianRupee} label="Entry fee">{d.entry_fee}</Fact>}
                {d.safety_notes && <Fact icon={ShieldAlert} label="Safety">{d.safety_notes}</Fact>}
              </dl>
              <p className="mt-4 text-xs text-muted-foreground">Distances and times are approximate. Conditions change with tides, weather and season — ask us before you set out.</p>
            </div>
          </Reveal>

          {nearbyLinks.length > 0 && (
            <Reveal delay={0.05} className="mt-6">
              <div className="rounded-[1.75rem] border bg-card p-6 sm:p-7">
                <h2 className="font-display text-xl font-medium">Nearby</h2>
                <ul className="mt-4 space-y-2">
                  {nearbyLinks.map((n) => (
                    <li key={n.label}>
                      {n.href ? (
                        <Link href={n.href} className="group flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 transition-colors hover:bg-muted">
                          <span>{n.label}</span>
                          <span className="flex items-center gap-2">
                            {n.access && <AccessBadge type={n.access} />}
                            <ArrowUpRight className="size-4 opacity-50 group-hover:opacity-100" aria-hidden />
                          </span>
                        </Link>
                      ) : (
                        <span className="block px-3 py-2.5 text-muted-foreground">{n.label}</span>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            </Reveal>
          )}
        </aside>
      </div>

      {(prev || next) && (
        <nav aria-label="More destinations" className="container-page grid gap-4 border-t pt-10 sm:grid-cols-2">
          {prev ? (
            <Link href={`/explore/${prev.slug}`} className="group rounded-2xl border bg-card p-5 transition-colors hover:border-primary/40">
              <span className="flex items-center gap-2 text-xs text-muted-foreground"><ArrowLeft className="size-3.5" aria-hidden /> Previous</span>
              <span className="mt-1 block font-display text-xl group-hover:text-primary">{prev.name}</span>
            </Link>
          ) : <span />}
          {next && (
            <Link href={`/explore/${next.slug}`} className="group rounded-2xl border bg-card p-5 text-right transition-colors hover:border-primary/40">
              <span className="flex items-center justify-end gap-2 text-xs text-muted-foreground">Next <ArrowRight className="size-3.5" aria-hidden /></span>
              <span className="mt-1 block font-display text-xl group-hover:text-primary">{next.name}</span>
            </Link>
          )}
        </nav>
      )}

      <RentCta
        title={meta.scooter ? `Ride to ${d.name} on your own scooter.` : `Ride to the trailhead for ${d.name}.`}
        body="Want to explore Gokarna? Rent your scooter today — pick your dates, see a transparent quote and we'll confirm personally."
      />
    </>
  );
}
