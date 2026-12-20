import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import {
  getDeliveryZones, getDestinations, getFaqs, getGallery, getPublishedReviews, getSiteSettings, getTrustPoints, getVehicles,
} from "@/features/site/queries";
import { formatINR } from "@/lib/format";
import { whatsappLink } from "@/features/whatsapp/templates";
import { siteUrl } from "@/lib/env";
import { todayKey } from "@/lib/time";
import { cn } from "@/lib/utils";
import { Hero } from "@/features/home/hero";
import { DestinationsScroller } from "@/features/home/destinations-scroller";
import { HowItWorks } from "@/features/home/how-it-works";
import { SectionHeading } from "@/features/home/section-heading";
import { FaqTeaser, FinalCta, GalleryStrip, LocalBusinessJsonLd, PlacesMarquee, ReviewsSection, TrustSection } from "@/features/home/sections";
import { FleetShowcase } from "@/features/home/fleet-showcase";

export const revalidate = 60;

export default async function HomePage() {
  const [settings, featured, allVehicles, zones, destinations, trust, reviews, gallery, faqs] = await Promise.all([
    getSiteSettings(),
    getVehicles({ featuredOnly: true }),
    getVehicles(),
    getDeliveryZones(),
    getDestinations(),
    getTrustPoints(),
    getPublishedReviews(),
    getGallery(),
    getFaqs(),
  ]);
  // Featured vehicles first, then the rest of the fleet, for the bento showcase.
  const fleet = [...featured, ...allVehicles.filter((v) => !featured.some((f) => f.id === v.id))].slice(0, 5);
  const whatsappHref = settings.whatsapp_number
    ? whatsappLink(settings.whatsapp_number, `Hi ${settings.business_name}, I'd like to rent a scooter in Gokarna.`)
    : null;
  const photoOf = (slug: string) => destinations.find((d) => d.slug === slug && d.hero_image_url)?.hero_image_url ?? null;
  const rates = allVehicles.map((v) => Number(v.today_rate)).filter((r) => r > 0);
  const heroFacts = {
    vehicles: allVehicles.length,
    fromRate: rates.length > 0 ? formatINR(Math.min(...rates)) : null,
    deliveryAreas: settings.delivery_enabled ? zones.length : 0,
  };

  return (
    <>
      <LocalBusinessJsonLd settings={settings} url={siteUrl} />
      <Hero
        imageUrl={settings.hero_image_url}
        videoUrl={settings.hero_video_url}
        tagline={settings.tagline}
        today={todayKey()}
        facts={heroFacts}
      />

      <PlacesMarquee places={destinations.map((d) => d.name)} />

      {fleet.length > 0 && (
        <section aria-labelledby="fleet-title" className="container-page py-20 lg:py-32">
          <SectionHeading
            id="fleet-title"
            eyebrow="Our fleet"
            title={
              <>
                Owned, serviced and <em className="font-normal text-primary italic">ready to ride.</em>
              </>
            }
            description="Every scooter is ours — no middlemen. Prices shown are today's live daily rates; your exact quote is itemised before you request."
            action={
              <Link href="/scooters" className={cn(buttonVariants({ variant: "outline" }), "h-11 rounded-full px-5")}>
                See all {allVehicles.length} vehicles <ArrowRight className="size-4" />
              </Link>
            }
          />
          <FleetShowcase vehicles={fleet} />
        </section>
      )}

      {destinations.length > 0 && (
        <DestinationsScroller
          destinations={destinations.map((d) => ({
            slug: d.slug,
            name: d.name,
            tagline: d.tagline,
            hero_image_url: d.hero_image_url,
            distance_km: d.distance_km,
            travel_time: d.travel_time,
            access_type: d.access_type,
          }))}
          heading={
            <SectionHeading
              id="sights-title"
              tone="inverse"
              eyebrow="Sightseeing"
              title="Beaches, cliffs and temple lanes — all within a short ride."
              description="Some of Gokarna's best coves have no road at all. We mark exactly how you reach each place, so you know where to park and when to walk."
              action={
                <Link href="/explore" className={cn(buttonVariants({ variant: "ghost" }), "h-11 rounded-full border border-sand/30 px-5 text-sand hover:bg-sand/10 hover:text-sand")}>
                  Explore Gokarna <ArrowRight className="size-4" />
                </Link>
              }
            />
          }
        />
      )}

      <HowItWorks />

      <TrustSection points={trust} imageUrl={photoOf("kudle-beach") ?? photoOf("om-beach")} />
      <ReviewsSection reviews={reviews} />
      <GalleryStrip images={gallery} />
      <FaqTeaser faqs={faqs} whatsappHref={whatsappHref} />
      <FinalCta whatsappHref={whatsappHref} imageUrl={photoOf("om-beach") ?? settings.hero_image_url} />
    </>
  );
}
