import type { Metadata } from "next";
import { Bike } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { Reveal } from "@/components/site/motion";
import { getVehicles } from "@/features/site/queries";
import { getPeriodAvailability, type PeriodAvailability } from "@/features/fleet-public/actions";
import { FleetBrowser } from "@/features/fleet-public/fleet-browser";
import { typeFromParams, windowFromParams, windowIsOrdered } from "@/features/fleet-public/lib";
import { todayKey } from "@/lib/time";

export const metadata: Metadata = {
  title: "Rent a scooter or motorcycle in Gokarna",
  description:
    "Browse our own fleet of scooters and motorcycles in Gokarna with today's live daily rates, availability for your dates and shop pickup or hotel delivery.",
  alternates: { canonical: "/scooters" },
};

export default async function ScootersPage({ searchParams }: PageProps<"/scooters">) {
  const sp = await searchParams;
  const vehicles = await getVehicles();
  const today = todayKey();
  const requested = windowFromParams(sp);
  const validWindow = requested && windowIsOrdered(requested) && requested.pickupDate >= today ? requested : null;

  let availability: PeriodAvailability | null = null;
  let availabilityError: string | null = null;
  if (validWindow) {
    const res = await getPeriodAvailability(validWindow);
    if (res.ok) availability = res.data;
    else availabilityError = res.error;
  }

  return (
    <div className="pt-28 pb-24 lg:pt-36">
      <header className="container-page">
        <Reveal>
          <p className="eyebrow">Our fleet</p>
          <h1 className="mt-3 max-w-3xl font-display text-[clamp(2.4rem,6vw,4.5rem)] leading-[1.02] font-medium text-balance">
            Find your ride for the coast road.
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg">
            Every vehicle is owned and serviced by us. Prices are today&apos;s live daily rates — add your dates to check availability, and
            you&apos;ll see an itemised quote before you send a request.
          </p>
        </Reveal>
      </header>
      <div className="container-page mt-12">
        {vehicles.length === 0 ? (
          <EmptyState icon={Bike} title="Our fleet is being updated" description="Please check back shortly or message us on WhatsApp for availability." />
        ) : (
          <FleetBrowser
            vehicles={vehicles}
            today={today}
            initialWindow={validWindow}
            initialType={typeFromParams(sp)}
            initialAvailability={availability}
            initialAvailabilityError={availabilityError}
          />
        )}
      </div>
    </div>
  );
}
