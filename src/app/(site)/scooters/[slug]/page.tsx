import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowUpRight, Check, ShieldCheck } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Reveal } from "@/components/site/motion";
import { getUpcomingRates, getVehicleBySlug, getVehicles } from "@/features/site/queries";
import { BookLink } from "@/features/fleet-public/book-link";
import { availabilityText, rateHint } from "@/features/fleet-public/lib";
import { RateStrip, SpecGrid } from "@/features/fleet-public/vehicle-details";
import { VehicleCard } from "@/features/fleet-public/vehicle-card";
import { VehicleGallery } from "@/features/fleet-public/vehicle-gallery";
import { formatINR } from "@/lib/format";
import { todayKey } from "@/lib/time";
import { cn } from "@/lib/utils";

export const revalidate = 60;

export async function generateMetadata({ params }: PageProps<"/scooters/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const v = await getVehicleBySlug(slug);
  if (!v) return { title: "Vehicle not found" };
  const description = (v.description || `Rent the ${v.name} in Gokarna.`).slice(0, 160);
  return {
    title: `${v.name} for rent in Gokarna`,
    description,
    alternates: { canonical: `/scooters/${v.slug}` },
    openGraph: { title: `${v.name} · Gokarna scooter rental`, description, images: v.images[0]?.url ? [v.images[0].url] : undefined },
  };
}

export default async function VehiclePage({ params }: PageProps<"/scooters/[slug]">) {
  const { slug } = await params;
  const vehicle = await getVehicleBySlug(slug);
  if (!vehicle) notFound();
  const [rates, all] = await Promise.all([getUpcomingRates(vehicle.id, 14), getVehicles()]);
  const today = todayKey();
  const related = all
    .filter((v) => v.id !== vehicle.id)
    .sort((a, b) => Number(b.vehicle_type === vehicle.vehicle_type) - Number(a.vehicle_type === vehicle.vehicle_type))
    .slice(0, 3);
  const avail = availabilityText(vehicle.available_now, vehicle.total_units);
  const hint = rateHint(vehicle.today_category);
  const images = vehicle.images.map((i) => ({ url: i.url, alt: i.alt }));
  const bookable = vehicle.total_units > 0;

  return (
    <div className="pt-24 pb-24 lg:pt-32">
      <div className="container-page">
        <Link href="/scooters" className="inline-flex items-center gap-1.5 rounded-full py-2 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" /> All vehicles
        </Link>

        <div className="mt-4 grid gap-10 lg:grid-cols-[1.15fr_0.85fr] lg:gap-14">
          <Reveal>
            <VehicleGallery images={images} name={vehicle.name} />
          </Reveal>

          <div className="lg:sticky lg:top-28 lg:self-start">
            <Reveal delay={0.05}>
              <p className="eyebrow">
                {vehicle.brand} · <span className="capitalize">{vehicle.vehicle_type}</span>
              </p>
              <h1 className="mt-3 font-display text-[clamp(2.3rem,5vw,3.8rem)] leading-[1.02] font-medium text-balance">{vehicle.name}</h1>
              {vehicle.description && <p className="mt-5 text-base leading-relaxed text-pretty text-muted-foreground">{vehicle.description}</p>}

              <div className="mt-7 rounded-[1.5rem] border bg-card p-5 sm:p-6">
                <div className="flex items-end justify-between gap-4">
                  <div>
                    <p className="text-xs font-medium text-muted-foreground">Today&apos;s daily rate</p>
                    <p className="mt-1 font-display text-4xl leading-none font-semibold text-primary tabular">{formatINR(vehicle.today_rate)}</p>
                    {hint && <p className="mt-2 text-xs font-semibold text-coral">{hint}</p>}
                  </div>
                  <p className="inline-flex items-center gap-1.5 rounded-full bg-muted px-3 py-1 text-xs font-medium">
                    <span className={cn("size-1.5 rounded-full", avail.tone === "ok" ? "bg-emerald-500" : avail.tone === "low" ? "bg-gold" : "bg-coral")} aria-hidden />
                    {avail.text}
                  </p>
                </div>
                <dl className="mt-5 grid grid-cols-2 gap-3 border-t border-dashed pt-4 text-sm">
                  <div>
                    <dt className="text-muted-foreground">Refundable deposit</dt>
                    <dd className="font-medium tabular">{formatINR(vehicle.security_deposit)}</dd>
                  </div>
                  {vehicle.weekly_rate ? (
                    <div>
                      <dt className="text-muted-foreground">7-day package</dt>
                      <dd className="font-medium tabular">{formatINR(vehicle.weekly_rate)}</dd>
                    </div>
                  ) : null}
                  {vehicle.monthly_rate ? (
                    <div>
                      <dt className="text-muted-foreground">30-day package</dt>
                      <dd className="font-medium tabular">{formatINR(vehicle.monthly_rate)}</dd>
                    </div>
                  ) : null}
                  {vehicle.min_rental_hours ? (
                    <div>
                      <dt className="text-muted-foreground">Minimum rental</dt>
                      <dd className="font-medium">{vehicle.min_rental_hours} hours</dd>
                    </div>
                  ) : null}
                </dl>
                {bookable ? (
                  <BookLink href={`/book/${vehicle.slug}`} className={cn(buttonVariants({ size: "lg" }), "mt-6 h-13 w-full rounded-full text-base")}>
                    Book this scooter <ArrowUpRight className="size-4" />
                  </BookLink>
                ) : (
                  <p className="mt-6 rounded-xl bg-muted px-4 py-3 text-sm text-muted-foreground">This vehicle isn&apos;t taking bookings right now.</p>
                )}
                <p className="mt-4 flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
                  <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" />
                  Booking requests are confirmed by our team after availability check. Nothing is charged online.
                </p>
              </div>
            </Reveal>
          </div>
        </div>

        <section aria-labelledby="rates-title" className="mt-16 lg:mt-20">
          <Reveal>
            <h2 id="rates-title" className="font-display text-2xl font-medium sm:text-3xl">
              Live rates for the next two weeks
            </h2>
            <p className="mt-2 mb-5 text-sm text-muted-foreground">Your quote is calculated day by day from these rates.</p>
            <RateStrip rates={rates} today={today} />
          </Reveal>
        </section>

        <section aria-labelledby="specs-title" className="mt-16 grid gap-10 lg:mt-20 lg:grid-cols-[1.15fr_0.85fr] lg:gap-14">
          <Reveal>
            <h2 id="specs-title" className="mb-5 font-display text-2xl font-medium sm:text-3xl">
              Specifications
            </h2>
            <SpecGrid vehicle={vehicle} />
          </Reveal>
          {vehicle.features.length > 0 && (
            <Reveal delay={0.05}>
              <h2 className="mb-5 font-display text-2xl font-medium sm:text-3xl">Features</h2>
              <ul className="space-y-3">
                {vehicle.features.map((f) => (
                  <li key={f} className="flex items-start gap-3 text-sm">
                    <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                      <Check className="size-3" />
                    </span>
                    {f}
                  </li>
                ))}
              </ul>
            </Reveal>
          )}
        </section>

        {related.length > 0 && (
          <section aria-labelledby="related-title" className="mt-20 lg:mt-28">
            <div className="flex items-end justify-between gap-4">
              <h2 id="related-title" className="font-display text-2xl font-medium sm:text-3xl">
                You might also like
              </h2>
              <Link href={`/compare?ids=${[vehicle.id, ...related.slice(0, 2).map((r) => r.id)].join(",")}`} className="text-sm font-medium text-primary underline-offset-4 hover:underline">
                Compare these
              </Link>
            </div>
            <ul className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {related.map((v) => (
                <li key={v.id}>
                  <VehicleCard vehicle={v} />
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}
