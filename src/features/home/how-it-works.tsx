"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ArrowRight } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/* Line illustrations drawn in currentColor with gold accents. */
const Illustrations = {
  scooter: (
    <svg viewBox="0 0 96 64" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <circle cx="20" cy="48" r="9" />
      <circle cx="76" cy="48" r="9" />
      <path d="M29 48h30l8-16h-14" />
      <path d="M67 32l-6-18h-8" />
      <path d="M38 48c0-9 6-14 14-14" />
      <path d="M20 39c4-8 12-9 20-7" className="text-gold" stroke="currentColor" />
      <circle cx="76" cy="48" r="2.5" fill="currentColor" />
    </svg>
  ),
  calendar: (
    <svg viewBox="0 0 96 64" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="22" y="10" width="52" height="46" rx="8" />
      <path d="M22 24h52M36 6v8M60 6v8" />
      <path d="M34 36h6M46 36h6M58 36h4M34 46h6" />
      <rect x="45" y="41" width="18" height="10" rx="3" className="text-gold" stroke="currentColor" fill="currentColor" fillOpacity=".18" />
    </svg>
  ),
  request: (
    <svg viewBox="0 0 96 64" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="28" y="6" width="40" height="52" rx="7" />
      <path d="M38 20h20M38 29h20M38 38h12" />
      <circle cx="66" cy="48" r="11" className="text-gold" stroke="currentColor" fill="currentColor" fillOpacity=".15" />
      <path d="M61 48l3.5 3.5L71 45" className="text-gold" stroke="currentColor" />
    </svg>
  ),
  explore: (
    <svg viewBox="0 0 96 64" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M6 50c10-6 18-6 28 0s18 6 28 0 18-6 28 0" />
      <path d="M14 58c10-5 18-5 28 0s18 5 28 0 14-4 20-1" opacity=".5" />
      <path d="M58 34c0-10 6-20 14-24-2 8-2 16 2 24" />
      <circle cx="30" cy="22" r="8" className="text-gold" stroke="currentColor" fill="currentColor" fillOpacity=".2" />
    </svg>
  ),
};

const STEPS = [
  {
    key: "scooter",
    title: "Choose your scooter",
    body: "Compare our own, serviced fleet — engine, comfort and today's live price, all upfront.",
    note: "Every vehicle belongs to us",
  },
  {
    key: "calendar",
    title: "Select your dates",
    body: "Pick pickup and return times. Weekend and festival rates are shown day by day, never hidden.",
    note: "Itemised quote before you send",
  },
  {
    key: "request",
    title: "Request your booking",
    body: "Send a request in a minute. Our team checks availability and approves it — then you pay a small UPI advance to confirm.",
    note: "Nothing is charged automatically",
  },
  {
    key: "explore",
    title: "Pick up and explore",
    body: "Collect from our shop or get it delivered to your stay. Helmets on, coast road ahead.",
    note: "Shop pickup or hotel delivery",
  },
] as const;

/**
 * Sticky scroll story on large screens: the heading and a live step counter stay
 * pinned while the four step panels scroll past. A simple stacked timeline on phones.
 */
export function HowItWorks() {
  const reduce = useReducedMotion();
  const [active, setActive] = useState(0);
  const refs = useRef<(HTMLLIElement | null)[]>([]);

  useEffect(() => {
    const els = refs.current.filter((el): el is HTMLLIElement => el !== null);
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) setActive(Number((e.target as HTMLElement).dataset.index));
        }
      },
      { rootMargin: "-45% 0px -45% 0px" },
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);

  return (
    <section aria-labelledby="how-title" className="relative bg-sand-deep/50 py-20 lg:py-0 dark:bg-muted/30">
      <div className="container-page grid gap-12 lg:grid-cols-[0.95fr_1.05fr] lg:gap-20">
        <div className="lg:sticky lg:top-0 lg:flex lg:h-svh lg:flex-col lg:justify-center">
          <p className="eyebrow">How it works</p>
          <h2 id="how-title" className="mt-3 font-display text-[clamp(2.2rem,4.8vw,4rem)] leading-[1.02] font-medium tracking-tight text-balance">
            From browsing to beach in <em className="font-normal text-primary italic">four steps.</em>
          </h2>
          <p className="mt-5 max-w-md text-base leading-relaxed text-muted-foreground">
            No automatic charges. You only pay a small UPI advance after our team has approved your request.
          </p>

          <div className="mt-10 hidden items-end gap-6 lg:flex" aria-hidden>
            <div className="relative h-[7.5rem] w-[9.5rem] overflow-hidden font-display text-[7.5rem] leading-none font-medium tracking-tighter text-primary tabular">
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span
                  key={active}
                  className="absolute inset-0"
                  initial={reduce ? false : { y: "100%" }}
                  animate={{ y: "0%" }}
                  exit={reduce ? undefined : { y: "-100%" }}
                  transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
                >
                  0{active + 1}
                </motion.span>
              </AnimatePresence>
            </div>
            <div className="mb-3 flex-1">
              <p className="text-sm font-medium">{STEPS[active].title}</p>
              <div className="mt-3 flex gap-1.5">
                {STEPS.map((s, i) => (
                  <span key={s.key} className="h-1 flex-1 overflow-hidden rounded-full bg-border">
                    <span
                      className="block h-full origin-left rounded-full bg-primary transition-transform duration-700 ease-out"
                      style={{ transform: `scaleX(${i <= active ? 1 : 0})` }}
                    />
                  </span>
                ))}
              </div>
            </div>
          </div>

          <Link href="/how-it-works" className={cn(buttonVariants({ variant: "outline" }), "mt-10 h-11 w-fit rounded-full px-5")}>
            Full details <ArrowRight className="size-4" />
          </Link>
        </div>

        <ol className="relative space-y-5 lg:space-y-0 lg:py-[20svh]">
          {STEPS.map((s, i) => (
            <li
              key={s.key}
              ref={(el) => {
                refs.current[i] = el;
              }}
              data-index={i}
              className="lg:flex lg:min-h-[70svh] lg:items-center"
            >
              <motion.article
                className={cn(
                  "relative w-full overflow-hidden rounded-[2rem] border p-6 transition-colors duration-700 sm:p-9",
                  active === i ? "bg-primary text-primary-foreground lg:shadow-[0_40px_80px_-40px_rgb(15_75_62/0.7)]" : "bg-card",
                )}
                initial={reduce ? false : { opacity: 0, y: 40 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: "-10% 0px" }}
                transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
              >
                <span
                  className={cn(
                    "pointer-events-none absolute -top-6 -right-2 font-display text-[9rem] leading-none font-medium tracking-tighter opacity-[0.08] select-none",
                  )}
                  aria-hidden
                >
                  0{i + 1}
                </span>
                <div className={cn("h-16 w-24", active === i ? "text-sand" : "text-primary")}>{Illustrations[s.key]}</div>
                <p className={cn("mt-6 text-xs font-semibold tracking-[0.16em] uppercase", active === i ? "text-gold" : "text-primary")}>
                  Step {i + 1}
                </p>
                <h3 className="mt-2 font-display text-[clamp(1.6rem,3vw,2.4rem)] leading-tight font-medium">{s.title}</h3>
                <p className={cn("mt-3 max-w-md text-base leading-relaxed", active === i ? "text-primary-foreground/80" : "text-muted-foreground")}>
                  {s.body}
                </p>
                <p
                  className={cn(
                    "mt-6 inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-medium",
                    active === i ? "bg-white/12 text-sand" : "bg-primary/8 text-primary",
                  )}
                >
                  <span className="size-1.5 rounded-full bg-gold" aria-hidden /> {s.note}
                </p>
              </motion.article>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
