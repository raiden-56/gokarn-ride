import Link from "next/link";
import { ArrowUpRight, Bike, Footprints, Sailboat, Ship, Mountain } from "lucide-react";
import { cn } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";
import { Reveal, SplitText } from "@/components/site/motion";
import type { AccessType } from "@/types/db";
import { accessMeta, toParagraphs } from "./access";

const ACCESS_ICON: Record<AccessType, typeof Bike> = {
  road: Bike,
  road_and_trek: Footprints,
  road_and_boat: Ship,
  trek: Mountain,
  boat: Sailboat,
  trek_or_boat: Footprints,
};

/** Access badge: green = ride all the way, gold = ride then walk/boat, coral = no road. */
export function AccessBadge({ type, className, long }: { type: AccessType; className?: string; long?: boolean }) {
  const meta = accessMeta(type);
  const Icon = ACCESS_ICON[type];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap ring-1 ring-inset",
        meta.className,
        className,
      )}
      title={meta.typeLabel}
    >
      <Icon className="size-3.5" aria-hidden />
      {long ? meta.typeLabel : meta.short}
      {!meta.scooter && <span className="sr-only"> — not reachable by scooter</span>}
    </span>
  );
}

export function AccessIcon({ type, className }: { type: AccessType; className?: string }) {
  const Icon = ACCESS_ICON[type];
  return <Icon className={className} aria-hidden />;
}

/** Standard page opening for pages without a dark hero (sits below the fixed header). */
export function PageIntro({
  eyebrow,
  title,
  lead,
  children,
  className,
}: {
  eyebrow: string;
  title: string;
  lead?: string;
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("relative overflow-hidden pt-28 pb-12 sm:pt-36 sm:pb-16", className)}>
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[420px] bg-[radial-gradient(60%_70%_at_85%_0%,color-mix(in_oklab,var(--color-gold)_22%,transparent),transparent_70%)]" />
      <div className="container-page">
        <Reveal>
          <p className="eyebrow">{eyebrow}</p>
        </Reveal>
        <SplitText as="h1" text={title} className="mt-4 max-w-4xl font-display text-4xl leading-[1.05] font-medium text-balance sm:text-6xl" />
        {lead && (
          <Reveal delay={0.15}>
            <p className="mt-6 max-w-2xl text-lg text-pretty text-muted-foreground sm:text-xl">{lead}</p>
          </Reveal>
        )}
        {children}
      </div>
    </section>
  );
}

/** Renders admin-entered text as paragraphs; shows a gentle note when it's empty. */
export function Paragraphs({ text, empty, className }: { text: string | null | undefined; empty?: string; className?: string }) {
  const paras = toParagraphs(text);
  if (paras.length === 0) {
    return empty ? <p className="rounded-xl border border-dashed bg-card/60 px-4 py-3 text-sm text-muted-foreground">{empty}</p> : null;
  }
  return (
    <div className={cn("space-y-4 text-pretty", className)}>
      {paras.map((p, i) => (
        <p key={i} className="whitespace-pre-line">
          {p}
        </p>
      ))}
    </div>
  );
}

/** Contextual call to action band linking to the fleet. */
export function RentCta({
  title = "Want to explore Gokarna? Rent your scooter today.",
  body = "Pick your dates, see a transparent day-by-day quote and request your scooter in a couple of minutes. We confirm every request personally.",
  className,
}: {
  title?: string;
  body?: string;
  className?: string;
}) {
  return (
    <section className={cn("container-page py-16 sm:py-24", className)}>
      <Reveal>
        <div className="relative overflow-hidden rounded-[2rem] bg-lagoon-deep px-6 py-12 text-sand sm:px-12 sm:py-16">
          <svg aria-hidden className="absolute inset-x-0 bottom-0 h-24 w-full opacity-15" viewBox="0 0 400 100" preserveAspectRatio="none">
            <path d="M0 60 Q50 40 100 60 T200 60 T300 60 T400 60 V100 H0Z" fill="#f6f3eb" />
            <path d="M0 78 Q50 62 100 78 T200 78 T300 78 T400 78 V100 H0Z" fill="#f6f3eb" opacity=".6" />
          </svg>
          <div aria-hidden className="absolute -top-16 -right-10 size-56 rounded-full bg-gold/25 blur-2xl" />
          <div className="relative grid gap-8 md:grid-cols-[1.4fr_auto] md:items-end">
            <div>
              <p className="text-xs font-semibold tracking-[0.18em] text-gold uppercase">Scooter rental in Gokarna</p>
              <h2 className="mt-3 max-w-2xl font-display text-3xl leading-tight font-medium text-balance sm:text-5xl">{title}</h2>
              <p className="mt-4 max-w-xl text-sand/75">{body}</p>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row md:flex-col">
              <Link href="/scooters" className={cn(buttonVariants({ size: "lg" }), "h-12 rounded-full bg-sand px-6 text-base text-ink hover:bg-sand/90")}>
                See scooters &amp; prices <ArrowUpRight className="size-4" />
              </Link>
              <Link href="/how-it-works" className={cn(buttonVariants({ variant: "ghost", size: "lg" }), "h-12 rounded-full px-6 text-base text-sand hover:bg-white/10 hover:text-sand")}>
                How booking works
              </Link>
            </div>
          </div>
        </div>
      </Reveal>
    </section>
  );
}

/** Small key/value fact row. */
export function Fact({ icon: Icon, label, children }: { icon: typeof Bike; label: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-3 py-3.5">
      <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
        <Icon className="size-4" aria-hidden />
      </span>
      <div className="min-w-0">
        <dt className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{label}</dt>
        <dd className="mt-0.5 text-sm text-pretty text-foreground">{children}</dd>
      </div>
    </div>
  );
}
