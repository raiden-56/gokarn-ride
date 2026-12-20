import { SmartImage } from "@/components/shared/smart-image";
import { Parallax, Reveal, SplitText } from "@/components/site/motion";
import { cn } from "@/lib/utils";

/**
 * Full-bleed dark hero used by /explore, /explore/[slug] and /about. The top
 * is darkened so the transparent header's sand-coloured text stays legible.
 */
export function DarkHero({
  image,
  alt,
  eyebrow,
  title,
  lead,
  credit,
  children,
  className,
  tall = true,
}: {
  image?: string | null;
  alt: string;
  eyebrow: React.ReactNode;
  title: string;
  lead?: string;
  credit?: string;
  children?: React.ReactNode;
  className?: string;
  tall?: boolean;
}) {
  return (
    <section className={cn("relative isolate flex overflow-hidden bg-lagoon-deep text-sand", tall ? "min-h-[88svh]" : "min-h-[72svh]", className)}>
      <div className="absolute inset-0 -z-10">
        <Parallax speed={0.18} className="absolute inset-x-0 -top-[10%] h-[120%]">
          <SmartImage src={image} alt={alt} label={title} fill priority sizes="100vw" className="object-cover" />
        </Parallax>
        <div aria-hidden className="absolute inset-0 bg-linear-to-b from-black/70 via-black/25 to-black/75" />
        <div aria-hidden className="absolute inset-0 bg-[radial-gradient(70%_60%_at_15%_100%,rgba(15,75,62,0.55),transparent_70%)]" />
      </div>
      <div className="container-page flex w-full flex-col justify-end pt-32 pb-14 sm:pb-20">
        <Reveal>
          <p className="text-xs font-semibold tracking-[0.2em] text-gold uppercase">{eyebrow}</p>
        </Reveal>
        <SplitText as="h1" text={title} className="mt-4 max-w-5xl font-display text-[2.6rem] leading-[1.02] font-medium text-balance sm:text-7xl lg:text-8xl" />
        {lead && (
          <Reveal delay={0.2}>
            <p className="mt-6 max-w-2xl text-lg text-pretty text-sand/85 sm:text-xl">{lead}</p>
          </Reveal>
        )}
        {children}
      </div>
      {credit && <p className="absolute right-4 bottom-3 max-w-[70%] text-right text-[11px] text-sand/60 sm:right-8">{credit}</p>}
    </section>
  );
}
