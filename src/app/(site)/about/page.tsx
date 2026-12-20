import type { Metadata } from "next";
import Link from "next/link";
import {
  Clock, Compass, HardHat, LifeBuoy, MapPin, MousePointerClick, Phone, Receipt, ShieldCheck, Sparkles, Wrench, type LucideIcon,
} from "lucide-react";
import { getSiteSettings, getTrustPoints } from "@/features/site/queries";
import { Reveal } from "@/components/site/motion";
import { buttonVariants } from "@/components/ui/button";
import { DarkHero } from "@/features/explore/dark-hero";
import { Paragraphs, RentCta } from "@/features/explore/editorial";
import { creditLineFor } from "@/features/explore/credits";
import { cn } from "@/lib/utils";

export const revalidate = 60;

export const metadata: Metadata = {
  title: "About us — a local, owner-run scooter rental in Gokarna",
  description: "Gokarna Ride is a local rental shop with its own fleet of well-maintained scooters. Meet the people behind your ride, and find our shop in Gokarna.",
  alternates: { canonical: "/about" },
  openGraph: { title: "About Gokarna Ride", url: "/about" },
};

const ICONS: Record<string, LucideIcon> = {
  wrench: Wrench,
  receipt: Receipt,
  "mouse-pointer-click": MousePointerClick,
  "hard-hat": HardHat,
  "map-pin": MapPin,
  compass: Compass,
  "life-buoy": LifeBuoy,
  "shield-check": ShieldCheck,
  phone: Phone,
  clock: Clock,
};

export default async function AboutPage() {
  const [s, trust] = await Promise.all([getSiteSettings(), getTrustPoints()]);
  const heroCredit = await creditLineFor(s.hero_image_url);
  const mapUrl = s.shop_map_url || (s.shop_lat !== null && s.shop_lng !== null ? `https://www.google.com/maps/search/?api=1&query=${s.shop_lat},${s.shop_lng}` : "");

  return (
    <>
      <DarkHero
        image={s.hero_image_url}
        alt={`${s.business_name} in Gokarna`}
        eyebrow={`About ${s.business_name}`}
        title="Local people, our own scooters, one small shop by the sea"
        lead={s.tagline || undefined}
        credit={heroCredit}
        tall={false}
      />

      <section className="container-page grid gap-10 py-20 sm:py-28 lg:grid-cols-[0.8fr_1.2fr] lg:gap-20">
        <Reveal>
          <p className="eyebrow">Our story</p>
          <h2 className="mt-4 font-display text-3xl leading-tight font-medium text-balance sm:text-5xl">Not a marketplace. A rental shop.</h2>
        </Reveal>
        <Reveal delay={0.08}>
          <Paragraphs
            text={s.about_story}
            className="font-display text-xl leading-relaxed text-foreground/90 sm:text-2xl"
            empty="Our story is being written — check back soon."
          />
        </Reveal>
      </section>

      <section className="border-y bg-card/50 py-20 sm:py-24">
        <div className="container-page grid gap-10 lg:grid-cols-3 lg:gap-12">
          <Reveal className="lg:col-span-1">
            <span className="flex size-12 items-center justify-center rounded-2xl bg-primary text-primary-foreground"><Wrench className="size-5" aria-hidden /></span>
            <h2 className="mt-5 font-display text-3xl font-medium text-balance">Every scooter is ours</h2>
          </Reveal>
          <Reveal delay={0.06} className="space-y-4 text-lg text-muted-foreground lg:col-span-2">
            <p>
              We don&apos;t list other people&apos;s bikes. Every vehicle you can book on this site belongs to our own fleet, is serviced by us, and is handed over by our own staff. When you message us, you&apos;re talking to the people who look after your scooter.
            </p>
            <p>
              That&apos;s why every request is checked by a person before it&apos;s approved, and why your quotation is locked once your booking is confirmed.
            </p>
          </Reveal>
        </div>
      </section>

      {trust.length > 0 && (
        <section className="container-page py-20 sm:py-28">
          <Reveal className="mb-12 max-w-2xl">
            <p className="eyebrow">Why riders choose us</p>
            <h2 className="mt-3 font-display text-3xl font-medium text-balance sm:text-5xl">What you can count on</h2>
          </Reveal>
          <ul className="grid gap-px overflow-hidden rounded-[1.75rem] border bg-border sm:grid-cols-2 lg:grid-cols-3">
            {trust.map((t, i) => {
              const Icon = ICONS[t.icon] ?? Sparkles;
              return (
                <Reveal as="li" key={t.id} delay={(i % 3) * 0.06} className="bg-card p-7">
                  <Icon className="size-6 text-primary" aria-hidden />
                  <h3 className="mt-5 font-display text-xl leading-snug font-medium">{t.title}</h3>
                  {t.description && <p className="mt-2 text-sm text-muted-foreground">{t.description}</p>}
                </Reveal>
              );
            })}
          </ul>
        </section>
      )}

      <section className="container-page pb-8">
        <Reveal>
          <div className="grid gap-8 overflow-hidden rounded-[2rem] border bg-card p-7 sm:p-10 md:grid-cols-[1.2fr_1fr] md:items-center">
            <div>
              <p className="eyebrow">Visit the shop</p>
              <h2 className="mt-3 font-display text-3xl font-medium">Find us in Gokarna</h2>
              <ul className="mt-6 space-y-4">
                {s.shop_address && (
                  <li className="flex gap-3"><MapPin className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden /><span>{s.shop_address}</span></li>
                )}
                {s.opening_hours && (
                  <li className="flex gap-3"><Clock className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden /><span>{s.opening_hours}</span></li>
                )}
                {s.phone && (
                  <li className="flex gap-3"><Phone className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden /><a href={`tel:${s.phone.replace(/\s/g, "")}`} className="hover:text-primary">{s.phone}</a></li>
                )}
              </ul>
            </div>
            <div className="flex flex-col gap-3">
              {mapUrl && (
                <a href={mapUrl} target="_blank" rel="noreferrer" className={cn(buttonVariants({ size: "lg" }), "h-12 rounded-full px-6")}>
                  <MapPin className="size-4" aria-hidden /> Open in Google Maps
                </a>
              )}
              <Link href="/contact" className={cn(buttonVariants({ variant: "outline", size: "lg" }), "h-12 rounded-full px-6")}>Contact us</Link>
            </div>
          </div>
        </Reveal>
      </section>

      <RentCta />
    </>
  );
}
