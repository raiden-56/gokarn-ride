"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, Footprints, MapPin, Sailboat, Bike } from "lucide-react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SmartImage } from "@/components/shared/smart-image";
import { buttonVariants } from "@/components/ui/button";
import { ACCESS_TYPE } from "@/lib/status";
import { cn } from "@/lib/utils";
import { isOptimizable } from "@/features/fleet-public/lib";
import type { AccessType } from "@/types/db";

if (typeof window !== "undefined") gsap.registerPlugin(ScrollTrigger);

export interface DestinationTeaser {
  slug: string;
  name: string;
  tagline: string;
  hero_image_url: string;
  distance_km: number | null;
  travel_time: string;
  access_type: AccessType;
}

function AccessIcon({ type }: { type: AccessType }) {
  if (type === "boat") return <Sailboat className="size-3.5" />;
  if (type === "trek" || type === "trek_or_boat")
    return <Footprints className="size-3.5" />;
  return <Bike className="size-3.5" />;
}

/**
 * Sightseeing teaser. Desktop (fine pointer, motion allowed): the section pins and the
 * cards scroll horizontally with the page. Elsewhere: native horizontal scroll-snap.
 */
export function DestinationsScroller({
  destinations,
  heading,
}: {
  destinations: DestinationTeaser[];
  heading: React.ReactNode;
}) {
  const sectionRef = useRef<HTMLElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const [pinned, setPinned] = useState(false);

  useEffect(() => {
    const section = sectionRef.current;
    const track = trackRef.current;
    if (!section || !track) return;
    const mm = gsap.matchMedia();
    mm.add(
      "(min-width: 1024px) and (pointer: fine) and (prefers-reduced-motion: no-preference)",
      () => {
        setPinned(true);
        const distance = () =>
          Math.max(0, track.scrollWidth - track.clientWidth);
        const tween = gsap.to(track, {
          x: () => -distance(),
          ease: "none",
          scrollTrigger: {
            trigger: section,
            start: "top top",
            end: () => `+=${distance()}`,
            pin: true,
            scrub: 0.8,
            invalidateOnRefresh: true,
            anticipatePin: 1,
          },
        });
        return () => {
          tween.scrollTrigger?.kill();
          tween.kill();
          gsap.set(track, { clearProps: "transform" });
          setPinned(false);
        };
      },
    );
    return () => mm.revert();
  }, [destinations.length]);

  // GSAP's pin moves <section> into its own "pin-spacer" element, outside React's
  // knowledge. This wrapper is the node React owns and removes on navigation;
  // without it React would try to detach the moved section and crash the route change.
  return (
    <div>
      <section
        ref={sectionRef}
        aria-labelledby="sights-title"
        className="relative overflow-hidden bg-ink py-20 text-sand lg:flex lg:h-svh lg:flex-col lg:justify-center lg:pt-24 lg:pb-10"
      >
        <span
          className="hollow-text pointer-events-none absolute -bottom-[3vw] left-1/2 -translate-x-1/2 font-display text-[19vw] leading-none font-medium tracking-tighter whitespace-nowrap text-sand/10 select-none"
          aria-hidden
        >
          Gokarna
        </span>
        <div className="relative container-page">{heading}</div>
        <div
          ref={trackRef}
          className={cn(
            "relative mt-10 flex gap-4 px-5 sm:gap-5 sm:px-8 lg:mt-10",
            pinned
              ? "overflow-visible lg:px-[max(2rem,calc((100vw-80rem)/2+2rem))]"
              : "no-scrollbar snap-x snap-mandatory overflow-x-auto scroll-px-5 pb-2 sm:scroll-px-8 lg:px-[max(2rem,calc((100vw-80rem)/2+2rem))]",
          )}
        >
          {destinations.map((d, i) => {
            const access = ACCESS_TYPE[d.access_type];
            return (
              <Link
                key={d.slug}
                href={`/explore/${d.slug}`}
                className="group relative block w-[78vw] max-w-[22rem] shrink-0 snap-start overflow-hidden rounded-[1.75rem] outline-none focus-visible:ring-3 focus-visible:ring-gold/70 sm:w-[22rem] lg:w-[24rem] lg:max-w-none"
              >
                <div className="relative aspect-[3/4] lg:aspect-auto lg:h-[min(30rem,52svh)]">
                  <SmartImage
                    src={d.hero_image_url}
                    alt={d.name}
                    label={d.name}
                    fill
                    unoptimized={!isOptimizable(d.hero_image_url)}
                    sizes="(min-width: 1024px) 384px, 78vw"
                    className="transition-transform duration-[1.4s] ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-[linear-gradient(180deg,transparent_35%,rgb(17_23_20/0.9))]" />
                  <span className="absolute top-4 left-4 font-display text-sm text-sand/80 tabular">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <span
                    className={cn(
                      "absolute top-4 right-4 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold backdrop-blur",
                      access.scooter
                        ? "bg-sand/90 text-ink"
                        : "bg-coral/95 text-white",
                    )}
                    title={access.label}
                  >
                    <AccessIcon type={d.access_type} />
                    {access.short}
                  </span>
                  <div className="absolute inset-x-0 bottom-0 p-5">
                    <h3 className="font-display text-2xl leading-tight font-medium text-sand">
                      {d.name}
                    </h3>
                    {d.tagline && (
                      <p className="mt-1.5 line-clamp-2 text-sm text-sand/75">
                        {d.tagline}
                      </p>
                    )}
                    <div className="mt-4 flex items-center justify-between gap-3 text-xs text-sand/80">
                      <span className="inline-flex items-center gap-1.5">
                        <MapPin className="size-3.5" />
                        {d.distance_km != null ? `${d.distance_km} km` : ""}
                        {d.distance_km != null && d.travel_time ? " · " : ""}
                        {d.travel_time}
                      </span>
                      <span className="flex size-9 items-center justify-center rounded-full bg-sand/15 transition-colors group-hover:bg-gold group-hover:text-ink">
                        <ArrowUpRight className="size-4" />
                      </span>
                    </div>
                    {!access.scooter && (
                      <p className="mt-3 text-xs font-medium text-gold">
                        {access.label}
                      </p>
                    )}
                  </div>
                </div>
              </Link>
            );
          })}
          <div className="flex w-[78vw] max-w-[22rem] shrink-0 snap-start flex-col justify-between rounded-[1.75rem] border border-sand/15 bg-lagoon-deep p-6 sm:w-[22rem] lg:h-[min(30rem,52svh)] lg:w-[24rem]">
            <p className="font-display text-3xl leading-tight font-medium text-balance">
              Want to explore Gokarna? Rent your scooter today.
            </p>
            <div className="mt-8 flex flex-col gap-3">
              <Link
                href="/scooters"
                className={cn(
                  buttonVariants({ size: "lg" }),
                  "h-12 rounded-full bg-sand text-base text-ink hover:bg-sand/90",
                )}
              >
                Browse scooters
              </Link>
              <Link
                href="/explore"
                className="text-center text-sm font-medium text-sand/80 underline-offset-4 hover:underline"
              >
                See every place &amp; route
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
