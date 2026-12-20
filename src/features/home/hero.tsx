"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, Compass } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { Magnetic, Parallax, SplitText } from "@/components/site/motion";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { isOptimizable } from "@/features/fleet-public/lib";
import { BookingWidget } from "./booking-widget";

const DEFAULT_HERO = "/images/hero/gokarna-hero.jpg";

/** Facts shown under the headline. All come from live data, never marketing copy. */
export interface HeroFacts {
  vehicles: number;
  fromRate: string | null;
  deliveryAreas: number;
}

/** Muted background video, only on wide screens without reduced motion. */
function HeroVideo({ src, poster }: { src: string; poster: string }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const wide = window.matchMedia("(min-width: 1024px)");
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setShow(wide.matches && !reduce.matches);
    update();
    wide.addEventListener("change", update);
    reduce.addEventListener("change", update);
    return () => {
      wide.removeEventListener("change", update);
      reduce.removeEventListener("change", update);
    };
  }, []);
  if (!show) return null;
  return <video className="absolute inset-0 size-full object-cover" src={src} poster={poster} autoPlay muted loop playsInline preload="metadata" aria-hidden />;
}

export function Hero({
  imageUrl,
  videoUrl,
  tagline,
  today,
  facts,
}: {
  imageUrl?: string | null;
  videoUrl?: string | null;
  tagline?: string | null;
  today: string;
  facts: HeroFacts;
}) {
  const reduce = useReducedMotion();
  const src = imageUrl || DEFAULT_HERO;
  const fade = (delay: number) =>
    reduce ? {} : { initial: { opacity: 0, y: 18 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.9, delay, ease: [0.22, 1, 0.36, 1] as const } };

  const factList = [
    facts.vehicles > 0 ? { value: String(facts.vehicles), label: facts.vehicles === 1 ? "vehicle to choose" : "vehicles to choose" } : null,
    facts.fromRate ? { value: facts.fromRate, label: "lowest rate today" } : null,
    facts.deliveryAreas > 0 ? { value: String(facts.deliveryAreas), label: facts.deliveryAreas === 1 ? "delivery area" : "delivery areas" } : null,
  ].filter((f): f is { value: string; label: string } => f !== null);

  return (
    <section className="relative isolate flex min-h-[100svh] flex-col overflow-hidden bg-ink text-sand">
      <div className="absolute inset-0 -z-10">
        <Parallax speed={0.2} className="absolute -inset-y-[10%] inset-x-0">
          <Image
            src={src}
            alt="Kudle Beach bay seen from the cliffs above Gokarna"
            fill
            priority
            sizes="100vw"
            unoptimized={!isOptimizable(src)}
            className="object-cover object-[60%_center]"
          />
          {videoUrl ? <HeroVideo src={videoUrl} poster={src} /> : null}
        </Parallax>
        {/* Legibility: dark at the top (header) and behind the headline, lighter towards the card side. */}
        <div className="absolute inset-0 bg-[linear-gradient(180deg,rgb(17_23_20/0.7)_0%,rgb(17_23_20/0.35)_30%,rgb(17_23_20/0.55)_62%,rgb(17_23_20/0.92)_100%)] lg:bg-[linear-gradient(95deg,rgb(17_23_20/0.86)_0%,rgb(17_23_20/0.6)_42%,rgb(17_23_20/0.2)_75%,rgb(17_23_20/0.35)_100%)]" />
        <div className="absolute inset-x-0 top-0 h-40 bg-gradient-to-b from-ink/70 to-transparent" />
      </div>

      <div className="container-page grid flex-1 content-center items-center gap-5 pt-20 pb-6 sm:gap-8 sm:pt-28 sm:pb-12 lg:grid-cols-[minmax(0,1.12fr)_minmax(0,0.88fr)] lg:gap-14 lg:pt-24 lg:pb-12 xl:gap-24">
        <div className="max-w-2xl">
          <motion.p
            {...fade(0.05)}
            className="mb-3 inline-flex w-fit items-center gap-2 rounded-full border border-sand/25 bg-sand/10 px-3 py-1 text-[11px] font-medium tracking-wide text-sand/90 backdrop-blur-sm sm:mb-5 sm:px-3.5 sm:py-1.5 sm:text-xs"
          >
            <span className="size-1.5 rounded-full bg-gold" aria-hidden />
            {tagline || "Scooter rental · Gokarna, Karnataka"}
          </motion.p>
          <SplitText
            as="h1"
            text="Your Gokarna Adventure Starts Here."
            delay={0.1}
            className="font-display text-[clamp(2.15rem,5.4vw,5.4rem)] leading-[0.98] font-medium tracking-[-0.035em] text-balance"
          />
          <motion.p {...fade(0.45)} className="mt-5 hidden max-w-lg text-base leading-relaxed text-sand/85 sm:block lg:text-lg">
            Beaches, temple lanes and cliff-top sunsets are spread along this coast. Pick up a well-kept scooter — or have it brought
            to your stay — and explore Gokarna at your own pace.
          </motion.p>
          <motion.div {...fade(0.6)} className="mt-7 hidden flex-wrap items-center gap-3 sm:flex">
            <Magnetic>
              <Link href="/scooters" className={cn(buttonVariants({ size: "lg" }), "h-12 rounded-full bg-sand px-6 text-base text-ink hover:bg-sand/90")}>
                Explore Scooters <ArrowRight className="size-4" />
              </Link>
            </Magnetic>
            <Link
              href="/explore"
              className={cn(buttonVariants({ variant: "ghost", size: "lg" }), "h-12 rounded-full border border-sand/35 px-6 text-base text-sand hover:bg-sand/10 hover:text-sand")}
            >
              <Compass className="size-4" /> Discover Gokarna
            </Link>
          </motion.div>
          {factList.length > 0 && (
            <motion.dl {...fade(0.75)} className="mt-10 hidden max-w-lg grid-cols-3 gap-6 border-t border-sand/20 pt-6 lg:grid">
              {factList.map((f) => (
                <div key={f.label}>
                  <dt className="sr-only">{f.label}</dt>
                  <dd className="font-display text-3xl leading-none font-medium">{f.value}</dd>
                  <dd className="mt-1.5 text-xs text-sand/70">{f.label}</dd>
                </div>
              ))}
            </motion.dl>
          )}
        </div>

        <motion.div {...fade(0.3)} className="w-full lg:max-w-md lg:justify-self-end">
          <BookingWidget today={today} />
          <div className="mt-3 flex items-center justify-between gap-3 text-xs text-sand/80 sm:hidden">
            <Link href="/scooters" className="inline-flex items-center gap-1 underline-offset-4 hover:underline">
              Browse all scooters <ArrowRight className="size-3" />
            </Link>
            <Link href="/explore" className="inline-flex items-center gap-1 underline-offset-4 hover:underline">
              <Compass className="size-3" /> Discover Gokarna
            </Link>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
