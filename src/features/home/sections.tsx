import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight, ArrowUpRight, Compass, HardHat, LifeBuoy, MapPin, MessageCircle, MousePointerClick, Quote, Receipt, ShieldCheck, Sparkles,
  Star, Wrench, type LucideIcon,
} from "lucide-react";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { buttonVariants } from "@/components/ui/button";
import { SmartImage } from "@/components/shared/smart-image";
import { Magnetic, Parallax, Reveal } from "@/components/site/motion";
import { cn } from "@/lib/utils";
import type { BusinessSettings, Faq, GalleryImage, Review, TrustPoint } from "@/types/db";
import { isOptimizable } from "@/features/fleet-public/lib";
import { SectionHeading } from "./section-heading";

const TRUST_ICONS: Record<string, LucideIcon> = {
  wrench: Wrench,
  receipt: Receipt,
  "mouse-pointer-click": MousePointerClick,
  "hard-hat": HardHat,
  "map-pin": MapPin,
  compass: Compass,
  "life-buoy": LifeBuoy,
  "shield-check": ShieldCheck,
};

/* ------------------------------------------------------------------ marquee band */

/** Running band of place names between the hero and the fleet. */
export function PlacesMarquee({ places }: { places: string[] }) {
  if (places.length === 0) return null;
  const items = [...places, ...places];
  return (
    <div className="relative overflow-hidden border-y bg-background py-5 sm:py-7" aria-hidden>
      <div className="marquee-track flex w-max animate-marquee-slow items-center gap-8 whitespace-nowrap sm:gap-12">
        {[0, 1].map((copy) => (
          <div key={copy} className="flex items-center gap-8 sm:gap-12">
            {items.map((p, i) => (
              <span key={`${copy}-${i}`} className="flex items-center gap-8 sm:gap-12">
                <span
                  className={cn(
                    "font-display text-3xl font-medium tracking-tight sm:text-5xl",
                    i % 2 === 1 ? "hollow-text text-primary/60" : "text-foreground",
                  )}
                >
                  {p}
                </span>
                <span className="size-2.5 rotate-45 rounded-[3px] bg-gold" />
              </span>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ trust bento */

function bentoSpan(index: number, count: number): string {
  if (index === 0) return "sm:col-span-2 lg:col-span-3 lg:row-span-2";
  if (index < 3) return "lg:col-span-3";
  // Remaining tiles fill whole rows: thirds when they divide evenly, halves otherwise.
  const tail = count - 3;
  const pos = index - 3;
  if (tail % 3 === 0) return "lg:col-span-2";
  if (tail % 2 === 0) return "lg:col-span-3";
  return pos < 3 ? "lg:col-span-2" : "lg:col-span-3";
}

/** Published, admin-confirmed trust points in an asymmetric bento grid. */
export function TrustSection({ points, imageUrl }: { points: TrustPoint[]; imageUrl?: string | null }) {
  if (points.length === 0) return null;
  return (
    <section aria-labelledby="why-title" className="container-page py-20 lg:py-32">
      <SectionHeading
        id="why-title"
        eyebrow="Why ride with us"
        title={
          <>
            A small local shop, <em className="font-normal text-primary italic">run properly.</em>
          </>
        }
      />
      <ul className="mt-12 grid auto-rows-[minmax(12rem,auto)] gap-4 sm:grid-cols-2 lg:mt-16 lg:grid-cols-6 lg:gap-5">
        {points.map((p, i) => {
          const Icon = TRUST_ICONS[p.icon] ?? Sparkles;
          if (i === 0) {
            return (
              <Reveal as="li" key={p.id} className={cn("group relative isolate flex min-h-[22rem] flex-col justify-end overflow-hidden rounded-[2rem] bg-lagoon-deep p-7 text-sand sm:p-9", bentoSpan(i, points.length))}>
                {imageUrl && (
                  <>
                    <Image
                      src={imageUrl}
                      alt=""
                      fill
                      sizes="(min-width: 1024px) 50vw, 100vw"
                      unoptimized={!isOptimizable(imageUrl)}
                      className="-z-10 object-cover opacity-45 transition-transform duration-[1.6s] group-hover:scale-105"
                    />
                    <div className="absolute inset-0 -z-10 bg-[linear-gradient(180deg,rgb(15_75_62/0.2),rgb(15_75_62/0.95))]" />
                  </>
                )}
                <span className="absolute top-7 left-7 flex size-14 items-center justify-center rounded-2xl bg-gold text-ink sm:top-9 sm:left-9">
                  <Icon className="size-6" />
                </span>
                <h3 className="max-w-md font-display text-[clamp(1.8rem,3.2vw,2.8rem)] leading-[1.05] font-medium">{p.title}</h3>
                <p className="mt-3 max-w-md text-base leading-relaxed text-sand/80">{p.description}</p>
              </Reveal>
            );
          }
          const accent = i === 2;
          return (
            <Reveal
              as="li"
              key={p.id}
              delay={(i % 3) * 0.08}
              className={cn(
                "group flex flex-col justify-between gap-6 rounded-[2rem] border p-6 transition-colors duration-500 sm:p-7",
                accent ? "border-transparent bg-gold/90 text-ink" : "bg-card hover:bg-primary hover:text-primary-foreground",
                bentoSpan(i, points.length),
              )}
            >
              <div className="flex items-start justify-between">
                <span
                  className={cn(
                    "flex size-12 items-center justify-center rounded-2xl transition-colors duration-500",
                    accent ? "bg-ink text-gold" : "bg-primary/10 text-primary group-hover:bg-white/15 group-hover:text-sand",
                  )}
                >
                  <Icon className="size-5" />
                </span>
                <span className="font-display text-sm opacity-40 tabular">{String(i + 1).padStart(2, "0")}</span>
              </div>
              <div>
                <h3 className="font-display text-2xl leading-snug font-medium">{p.title}</h3>
                <p
                  className={cn(
                    "mt-2 text-sm leading-relaxed transition-colors duration-500",
                    accent ? "text-ink/75" : "text-muted-foreground group-hover:text-primary-foreground/80",
                  )}
                >
                  {p.description}
                </p>
              </div>
            </Reveal>
          );
        })}
      </ul>
    </section>
  );
}

/* ------------------------------------------------------------------ reviews */

/** Only rendered when genuine, published reviews exist. */
export function ReviewsSection({ reviews }: { reviews: Review[] }) {
  if (reviews.length === 0) return null;
  const [lead, ...rest] = reviews;
  const avg = reviews.reduce((s, r) => s + r.rating, 0) / reviews.length;
  return (
    <section aria-labelledby="reviews-title" className="bg-ink py-20 text-sand lg:py-32">
      <div className="container-page grid gap-12 lg:grid-cols-[1.1fr_0.9fr] lg:gap-20">
        <Reveal>
          <p className="eyebrow text-gold">Rider stories</p>
          <Quote className="mt-8 size-12 text-gold" aria-hidden />
          <blockquote id="reviews-title" className="mt-6 font-display text-[clamp(1.7rem,3.4vw,2.8rem)] leading-[1.15] font-medium text-balance">
            {lead.body}
          </blockquote>
          <p className="mt-8 text-sm">
            <span className="font-semibold">{lead.customer_name}</span>
            {lead.location && <span className="text-sand/60"> · {lead.location}</span>}
            {lead.is_verified && <span className="ml-2 text-gold">Verified rental</span>}
          </p>
        </Reveal>
        <div className="flex flex-col gap-4">
          <Reveal className="flex items-end gap-4 rounded-[1.75rem] border border-sand/15 p-6">
            <p className="font-display text-6xl leading-none font-medium tabular">{avg.toFixed(1)}</p>
            <div>
              <div className="flex gap-0.5" aria-label={`Average rating ${avg.toFixed(1)} out of 5`}>
                {Array.from({ length: 5 }, (_, k) => (
                  <Star key={k} className={cn("size-4", k < Math.round(avg) ? "fill-gold text-gold" : "text-sand/25")} aria-hidden />
                ))}
              </div>
              <p className="mt-1 text-xs text-sand/60">
                from {reviews.length} published review{reviews.length === 1 ? "" : "s"}
              </p>
            </div>
          </Reveal>
          {rest.slice(0, 2).map((r, i) => (
            <Reveal key={r.id} delay={0.08 * (i + 1)} className="rounded-[1.75rem] border border-sand/15 p-6">
              <p className="line-clamp-4 text-sm leading-relaxed text-sand/85">{r.body}</p>
              <p className="mt-4 text-xs font-medium">
                {r.customer_name}
                {r.location && <span className="text-sand/55"> · {r.location}</span>}
              </p>
            </Reveal>
          ))}
          <Link href="/reviews" className="mt-2 inline-flex items-center gap-2 text-sm font-medium text-gold underline-offset-4 hover:underline">
            Read all reviews <ArrowRight className="size-4" />
          </Link>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ gallery */

/** Two counter-moving film strips of coastline photos. */
export function GalleryStrip({ images }: { images: GalleryImage[] }) {
  if (images.length === 0) return null;
  const half = Math.ceil(images.length / 2);
  const rows = [images.slice(0, half), images.slice(half).length > 0 ? images.slice(half) : images.slice(0, half)];
  return (
    <section aria-labelledby="gallery-title" className="overflow-hidden py-20 lg:py-32">
      <div className="container-page">
        <SectionHeading
          id="gallery-title"
          eyebrow="Gallery"
          title={
            <>
              Postcards from the <em className="font-normal text-primary italic">coast road.</em>
            </>
          }
          action={
            <Link href="/gallery" className={cn(buttonVariants({ variant: "outline" }), "h-11 rounded-full px-5")}>
              Open gallery <ArrowRight className="size-4" />
            </Link>
          }
        />
      </div>
      <div className="mt-12 space-y-4 lg:mt-16 lg:space-y-5">
        {rows.map((row, r) => (
          <div key={r} className="mask-fade-x">
            <ul className={cn("marquee-track flex w-max gap-4 lg:gap-5", r === 0 ? "animate-marquee-slow" : "animate-marquee-reverse")}>
              {[...row, ...row, ...row, ...row].map((g, i) => (
                <li
                  key={`${g.id}-${i}`}
                  aria-hidden={i >= row.length}
                  className={cn(
                    "group relative h-56 shrink-0 overflow-hidden rounded-[1.5rem] bg-muted sm:h-72",
                    i % 3 === 0 ? "w-[20rem] sm:w-[28rem]" : i % 3 === 1 ? "w-[14rem] sm:w-[19rem]" : "w-[17rem] sm:w-[23rem]",
                  )}
                >
                  <SmartImage
                    src={g.url}
                    alt={i < row.length ? g.caption || "Gokarna" : ""}
                    label={g.caption}
                    fill
                    unoptimized={!isOptimizable(g.url)}
                    sizes="(min-width: 640px) 28rem, 20rem"
                    className="transition-transform duration-[1.2s] group-hover:scale-105"
                  />
                  {g.caption && (
                    <span className="absolute bottom-3 left-3 translate-y-2 rounded-full bg-background/90 px-3 py-1 text-xs font-medium opacity-0 backdrop-blur transition-all duration-500 group-hover:translate-y-0 group-hover:opacity-100">
                      {g.caption}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ FAQ */

export function FaqTeaser({ faqs, whatsappHref }: { faqs: Faq[]; whatsappHref?: string | null }) {
  if (faqs.length === 0) return null;
  return (
    <section aria-labelledby="faq-title" className="container-page grid gap-10 py-20 lg:grid-cols-[0.85fr_1.15fr] lg:gap-20 lg:py-32">
      <div className="flex flex-col gap-8">
        <Reveal>
          <p className="eyebrow">Good to know</p>
          <h2 id="faq-title" className="mt-3 font-display text-[clamp(2.2rem,4.6vw,3.6rem)] leading-[1.03] font-medium text-balance">
            Questions riders ask <em className="font-normal text-primary italic">before booking.</em>
          </h2>
        </Reveal>
        <Reveal delay={0.1} className="rounded-[2rem] bg-primary p-7 text-primary-foreground">
          <MessageCircle className="size-7 text-gold" aria-hidden />
          <p className="mt-4 font-display text-2xl leading-snug font-medium">Still unsure about something?</p>
          <p className="mt-2 text-sm text-primary-foreground/75">Licences, deposits, fuel, delivery — message us and a real person replies.</p>
          <div className="mt-6 flex flex-wrap gap-3">
            {whatsappHref && (
              <a href={whatsappHref} target="_blank" rel="noreferrer" className={cn(buttonVariants(), "h-11 rounded-full bg-sand px-5 text-ink hover:bg-sand/90")}>
                Ask on WhatsApp
              </a>
            )}
            <Link href="/faq" className={cn(buttonVariants({ variant: "ghost" }), "h-11 rounded-full border border-white/25 px-5 hover:bg-white/10 hover:text-current")}>
              All FAQs <ArrowRight className="size-4" />
            </Link>
          </div>
        </Reveal>
      </div>
      <Reveal>
        <Accordion className="border-t">
          {faqs.slice(0, 5).map((f, i) => (
            <AccordionItem key={f.id} value={f.id} className="border-b">
              <AccordionTrigger className="gap-6 py-6 text-left font-display text-lg font-medium hover:no-underline sm:text-2xl">
                <span className="flex items-baseline gap-5">
                  <span className="font-sans text-sm text-muted-foreground tabular">{String(i + 1).padStart(2, "0")}</span>
                  {f.question}
                </span>
              </AccordionTrigger>
              <AccordionContent className="pb-6 pl-10 text-base text-muted-foreground">
                <p className="max-w-2xl leading-relaxed whitespace-pre-line">{f.answer}</p>
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </Reveal>
    </section>
  );
}

/* ------------------------------------------------------------------ final CTA */

function SpinningBadge() {
  const text = "Ride the Konkan coast · Gokarna · ";
  return (
    <div className="relative size-32 sm:size-40" aria-hidden>
      <svg viewBox="0 0 200 200" className="absolute inset-0 size-full animate-spin-slow">
        <defs>
          <path id="cta-circle" d="M100,100 m-78,0 a78,78 0 1,1 156,0 a78,78 0 1,1 -156,0" />
        </defs>
        <text className="fill-current text-[17px] font-semibold uppercase">
          {/* textLength = circumference (2π·78), so the phrase wraps the ring exactly once. */}
          <textPath href="#cta-circle" textLength="488" lengthAdjust="spacing">
            {text}
          </textPath>
        </text>
      </svg>
      <span className="absolute inset-0 m-auto flex size-14 items-center justify-center rounded-full bg-gold text-ink sm:size-16">
        <ArrowUpRight className="size-6" />
      </span>
    </div>
  );
}

export function FinalCta({ whatsappHref, imageUrl }: { whatsappHref?: string | null; imageUrl?: string | null }) {
  return (
    <section aria-labelledby="cta-title" className="px-3 pb-3 sm:px-5 sm:pb-5">
      <div className="relative isolate mx-auto overflow-hidden rounded-[2rem] bg-lagoon-deep text-sand lg:rounded-[2.75rem]">
        {imageUrl && (
          <div className="absolute inset-0 -z-10">
            <Parallax speed={0.25} className="absolute -inset-y-[15%] inset-x-0">
              <Image src={imageUrl} alt="" fill sizes="100vw" unoptimized={!isOptimizable(imageUrl)} className="object-cover" />
            </Parallax>
            <div className="absolute inset-0 bg-[linear-gradient(110deg,rgb(15_75_62/0.95)_0%,rgb(15_75_62/0.75)_45%,rgb(17_23_20/0.35)_100%)]" />
          </div>
        )}
        <div className="container-page grid items-end gap-12 py-20 sm:py-24 lg:grid-cols-[1fr_auto] lg:py-36">
          <div className="max-w-3xl">
            <p className="text-xs font-semibold tracking-[0.18em] text-gold uppercase">Ready when you are</p>
            <h2 id="cta-title" className="mt-5 font-display text-[clamp(2.6rem,7vw,6rem)] leading-[0.95] font-medium tracking-[-0.03em] text-balance">
              The coast is waiting. <span className="hollow-text text-sand">Your scooter</span> is too.
            </h2>
            <p className="mt-6 max-w-xl text-base text-sand/80 sm:text-lg">
              Send a booking request in a minute — our team confirms availability and gets back to you quickly.
            </p>
            <div className="mt-10 flex flex-wrap items-center gap-3">
              <Magnetic strength={0.35}>
                <Link href="/scooters" className={cn(buttonVariants({ size: "lg" }), "h-14 rounded-full bg-sand px-8 text-base text-ink hover:bg-sand/90")}>
                  Book your scooter <ArrowRight className="size-4" />
                </Link>
              </Magnetic>
              {whatsappHref && (
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noreferrer"
                  className={cn(buttonVariants({ variant: "ghost", size: "lg" }), "h-14 rounded-full border border-sand/35 px-7 text-base hover:bg-white/10 hover:text-sand")}
                >
                  Ask on WhatsApp
                </a>
              )}
            </div>
          </div>
          <Link href="/scooters" className="hidden w-fit text-sand transition-transform duration-500 hover:scale-105 lg:block" aria-label="Browse scooters">
            <SpinningBadge />
          </Link>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ JSON-LD */

export function LocalBusinessJsonLd({ settings, url }: { settings: BusinessSettings; url: string }) {
  const data: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "LocalBusiness",
    additionalType: "https://schema.org/AutoRental",
    name: settings.business_name,
    url,
    telephone: settings.phone || undefined,
    email: settings.email || undefined,
    description: settings.tagline || undefined,
    image: settings.hero_image_url ? new URL(settings.hero_image_url, url).toString() : undefined,
    address: settings.shop_address
      ? { "@type": "PostalAddress", streetAddress: settings.shop_address, addressLocality: "Gokarna", addressRegion: "Karnataka", addressCountry: "IN" }
      : undefined,
    geo:
      settings.shop_lat != null && settings.shop_lng != null
        ? { "@type": "GeoCoordinates", latitude: settings.shop_lat, longitude: settings.shop_lng }
        : undefined,
    hasMap: settings.shop_map_url || undefined,
    sameAs: settings.social_instagram ? [settings.social_instagram] : undefined,
    currenciesAccepted: "INR",
  };
  const json = JSON.stringify(data).replace(/</g, "\\u003c");
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: json }} />;
}
