import type { Metadata } from "next";
import Link from "next/link";
import { ArrowDown } from "lucide-react";
import { getDestinations, getRoutes, getSiteSettings } from "@/features/site/queries";
import { Reveal } from "@/components/site/motion";
import { EmptyState } from "@/components/shared/empty-state";
import { DarkHero } from "@/features/explore/dark-hero";
import { DestinationCard } from "@/features/explore/destination-card";
import { DestinationMap, type MapDestination } from "@/features/explore/destination-map";
import { RouteCard } from "@/features/explore/route-card";
import { RentCta } from "@/features/explore/editorial";
import { ACCESS_GROUP, ACCESS_GROUP_META } from "@/features/explore/access";
import { cn } from "@/lib/utils";
import { creditLineFor } from "@/features/explore/credits";

export const revalidate = 60;

export const metadata: Metadata = {
  title: "Explore Gokarna by scooter — beaches, temples, forts & day trips",
  description:
    "A rider's guide to Gokarna: Om Beach, Kudle, Half Moon and Paradise Beach, Mahabaleshwar Temple, Mirjan Fort and Yana. Distances, best times and honest access notes — which places you can ride to and which need a trek or boat.",
  alternates: { canonical: "/explore" },
  openGraph: { title: "Explore Gokarna by scooter", description: "Beaches, temples, forts and ready-made itineraries for your scooter rental in Gokarna.", url: "/explore" },
};

export default async function ExplorePage() {
  const [destinations, routes, settings] = await Promise.all([getDestinations(), getRoutes(), getSiteSettings()]);
  const heroImage = destinations.find((d) => d.hero_image_url)?.hero_image_url || settings.hero_image_url;
  const heroCredit = destinations.find((d) => d.hero_image_url === heroImage)?.hero_image_credit || (await creditLineFor(heroImage));
  const counts = {
    road: destinations.filter((d) => ACCESS_GROUP[d.access_type] === "road").length,
    mixed: destinations.filter((d) => ACCESS_GROUP[d.access_type] === "mixed").length,
    no_road: destinations.filter((d) => ACCESS_GROUP[d.access_type] === "no_road").length,
  };

  const mapDestinations: MapDestination[] = destinations
    .map((d, i) => ({ d, number: i + 1 }))
    .filter(({ d }) => d.lat !== null && d.lng !== null)
    .map(({ d, number }) => ({
      slug: d.slug,
      name: d.name,
      tagline: d.tagline,
      category: d.category,
      lat: Number(d.lat),
      lng: Number(d.lng),
      access_type: d.access_type,
      distance_km: d.distance_km === null ? null : Number(d.distance_km),
      travel_time: d.travel_time,
      map_url: d.map_url,
      number,
    }));
  const shop =
    settings.shop_lat !== null && settings.shop_lng !== null
      ? {
          name: settings.business_name,
          address: settings.shop_address,
          lat: Number(settings.shop_lat),
          lng: Number(settings.shop_lng),
          mapUrl: settings.shop_map_url || `https://www.google.com/maps/search/?api=1&query=${settings.shop_lat},${settings.shop_lng}`,
        }
      : null;

  return (
    <>
      <DarkHero
        image={heroImage}
        alt="The coastline at Gokarna"
        eyebrow="Explore Gokarna · Rider's guide"
        title="Temple streets, hidden coves and the road to the Ghats"
        lead="Everything worth a ride from our shop — with honest notes on where your scooter can go, where you park and walk, and which beaches are reached only on foot or by boat."
        credit={heroCredit || undefined}
      >
        <Reveal delay={0.35}>
          <div className="mt-10 flex flex-wrap items-center gap-x-8 gap-y-4 text-sm">
            <p><span className="font-display text-3xl text-sand tabular">{destinations.length}</span> <span className="text-sand/70">places</span></p>
            <p><span className="font-display text-3xl text-sand tabular">{counts.road}</span> <span className="text-sand/70">ride all the way</span></p>
            <p><span className="font-display text-3xl text-sand tabular">{counts.mixed}</span> <span className="text-sand/70">ride, then walk or boat</span></p>
            <p><span className="font-display text-3xl text-sand tabular">{counts.no_road}</span> <span className="text-sand/70">trek or boat only</span></p>
            <a href="#places" className="ml-auto hidden items-center gap-2 rounded-full border border-sand/30 px-4 py-2 font-medium text-sand transition-colors hover:bg-white/10 sm:inline-flex">
              Start exploring <ArrowDown className="size-4" aria-hidden />
            </a>
          </div>
        </Reveal>
      </DarkHero>

      {/* intro */}
      <section className="container-page grid gap-10 py-20 sm:py-28 lg:grid-cols-[0.9fr_1.1fr] lg:gap-20">
        <Reveal>
          <p className="eyebrow">Before you ride</p>
          <h2 className="mt-4 font-display text-3xl leading-tight font-medium text-balance sm:text-5xl">Gokarna rewards the curious — and the well-prepared.</h2>
        </Reveal>
        <Reveal delay={0.1} className="space-y-5 text-lg text-muted-foreground text-pretty">
          <p>
            The temple town sits at the head of a string of coves. A scooter gets you from the car street to Kudle and Om Beach in minutes, and further inland to the laterite walls of Mirjan Fort and the black rocks of Yana.
          </p>
          <p>
            Not everything is on a road. <strong className="font-semibold text-foreground">Half Moon and Paradise Beach have no road access</strong> — you ride to Om Beach, park, and continue on the coastal trail or by boat. Every place below is colour-coded so you know before you go.
          </p>
          <ul className="grid gap-3 pt-2 text-base sm:grid-cols-3">
            {(Object.keys(ACCESS_GROUP_META) as (keyof typeof ACCESS_GROUP_META)[]).map((g) => (
              <li key={g} className="rounded-2xl border bg-card p-4">
                <span className="flex items-center gap-2 text-sm font-semibold text-foreground">
                  <span className="size-2.5 rounded-full" style={{ backgroundColor: ACCESS_GROUP_META[g].pin }} aria-hidden />
                  {ACCESS_GROUP_META[g].label}
                </span>
                <span className="mt-1.5 block text-sm">{ACCESS_GROUP_META[g].legend}.</span>
              </li>
            ))}
          </ul>
        </Reveal>
      </section>

      {/* destinations */}
      <section id="places" className="container-page scroll-mt-24 pb-20 sm:pb-28">
        <div className="mb-10 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="eyebrow">The places</p>
            <h2 className="mt-3 font-display text-3xl font-medium sm:text-5xl">Where to go</h2>
          </div>
          <a href="#map" className="text-sm font-semibold text-primary underline-offset-4 hover:underline">See them on the map</a>
        </div>
        {destinations.length === 0 ? (
          <EmptyState title="Destination guides are on their way" description="We're writing up our favourite places around Gokarna. Ask us on WhatsApp in the meantime." />
        ) : (
          <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {destinations.map((d, i) => (
              <Reveal as="li" key={d.id} delay={(i % 3) * 0.08} className={cn(i === 0 && "sm:col-span-2")}>
                <DestinationCard d={d} index={i} featured={i === 0} />
              </Reveal>
            ))}
          </ul>
        )}
      </section>

      {/* map */}
      {mapDestinations.length > 0 && (
        <section id="map" className="scroll-mt-24 border-y bg-card/50 py-20 sm:py-28">
          <div className="container-page">
            <div className="mb-10 max-w-2xl">
              <p className="eyebrow">Map</p>
              <h2 className="mt-3 font-display text-3xl font-medium text-balance sm:text-5xl">Plot your ride from the shop</h2>
              <p className="mt-4 text-muted-foreground">Tap or focus a pin for distances and access, then open the guide or jump straight into Google Maps for turn-by-turn directions.</p>
            </div>
            <DestinationMap destinations={mapDestinations} shop={shop} />
          </div>
        </section>
      )}

      {/* routes */}
      <section id="routes" className="container-page scroll-mt-24 py-20 sm:py-28">
        <div className="mb-10 flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl">
            <p className="eyebrow">Suggested routes</p>
            <h2 className="mt-3 font-display text-3xl font-medium text-balance sm:text-5xl">Half a day, a full day, or two</h2>
            <p className="mt-4 text-muted-foreground">Ready-made itineraries we give our own riders — timed for cooler mornings and sunsets, with the trek sections clearly marked.</p>
          </div>
        </div>
        {routes.length === 0 ? (
          <EmptyState title="Itineraries coming soon" description="Message us and we'll suggest a route for your days in Gokarna." />
        ) : (
          <ul className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {routes.map((r, i) => (
              <Reveal as="li" key={r.id} delay={i * 0.08}>
                <RouteCard route={r} />
              </Reveal>
            ))}
          </ul>
        )}
        <p className="mt-8 text-sm text-muted-foreground">
          Planning something longer? <Link href="/contact" className="font-semibold text-primary underline-offset-4 hover:underline">Ask us for a custom route</Link>.
        </p>
      </section>

      <RentCta />
    </>
  );
}
