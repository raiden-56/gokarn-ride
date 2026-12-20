import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { getDeliveryZones, getRentalExtras, getSiteSettings, getVehicleBySlug } from "@/features/site/queries";
import { BookingWizard } from "@/features/booking/components/booking-wizard";
import type { WizardData } from "@/features/booking/components/wizard-model";
import { defaultWindow, windowFromParams, windowIsOrdered } from "@/features/fleet-public/lib";
import { todayKey } from "@/lib/time";

export async function generateMetadata({ params }: PageProps<"/book/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const v = await getVehicleBySlug(slug);
  return { title: v ? `Book the ${v.name}` : "Book a scooter", robots: { index: false } };
}

export default async function BookPage({ params, searchParams }: PageProps<"/book/[slug]">) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const vehicle = await getVehicleBySlug(slug);
  if (!vehicle || vehicle.total_units === 0) notFound();
  const [settings, zones, extras] = await Promise.all([getSiteSettings(), getDeliveryZones(), getRentalExtras()]);
  const today = todayKey(settings.timezone || undefined);
  const fromQuery = windowFromParams(sp);
  const initial = fromQuery && windowIsOrdered(fromQuery) && fromQuery.pickupDate >= today ? fromQuery : defaultWindow(today);
  const img = vehicle.images[0];

  const data: WizardData = {
    today,
    vehicle: {
      id: vehicle.id,
      slug: vehicle.slug,
      name: vehicle.name,
      brand: vehicle.brand,
      image: img?.url ?? null,
      imageAlt: img?.alt || vehicle.name,
      seats: vehicle.seats,
      helmets: vehicle.helmets_included,
    },
    settings: {
      businessName: settings.business_name,
      shopAddress: settings.shop_address,
      shopMapUrl: settings.shop_map_url,
      openingHours: settings.opening_hours,
      deliveryEnabled: settings.delivery_enabled,
      deliveryMinHours: Number(settings.delivery_min_hours) || 0,
      deliverySlots: settings.delivery_slots ?? [],
      collectionSlots: settings.collection_slots ?? [],
      pickupInstructions: settings.pickup_instructions,
      requiredDocuments: settings.required_documents,
      cancellationPolicy: settings.cancellation_policy,
    },
    zones: zones.map((z) => ({ ...z, delivery_fee: Number(z.delivery_fee), collection_fee: Number(z.collection_fee) })),
    extras: extras.map((x) => ({ ...x, price: Number(x.price) })),
  };

  return (
    <div className="container-page pt-24 pb-16 lg:pt-32 lg:pb-24">
      <Link href={`/scooters/${vehicle.slug}`} className="inline-flex items-center gap-1.5 rounded-full py-2 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> {vehicle.name}
      </Link>
      <header className="mt-3 mb-10 max-w-3xl">
        <p className="eyebrow">Booking request</p>
        <h1 className="mt-3 font-display text-[clamp(2rem,4.5vw,3.4rem)] leading-[1.04] font-medium text-balance">
          Request the {vehicle.name}
        </h1>
        <p className="mt-4 flex items-start gap-2 text-sm leading-relaxed text-muted-foreground">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" />
          No payment now. Our team checks availability and approves your request, then you pay a small advance by UPI to confirm.
        </p>
      </header>
      <BookingWizard data={data} initial={initial} />
    </div>
  );
}
