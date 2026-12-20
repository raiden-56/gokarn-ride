import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { PageHeader } from "@/components/admin/page-header";
import { DestinationForm } from "@/features/admin/content/destination-form";
import type { Destination } from "@/types/db";

export const metadata = { title: "New destination" };

export default async function NewDestinationPage() {
  await requireRole("admin", "/admin/sightseeing/destinations/new");
  // The id is generated up-front so uploaded images go to destinations/<id>.
  const blank: Destination = {
    id: crypto.randomUUID(),
    slug: "",
    name: "",
    category: "beach",
    tagline: "",
    summary: "",
    description: "",
    hero_image_url: "",
    hero_image_credit: "",
    distance_km: null,
    travel_time: "",
    best_time: "",
    access_type: "road",
    scooter_accessible: true,
    access_notes: "",
    safety_notes: "",
    parking_info: "",
    entry_fee: "",
    map_url: "",
    lat: null,
    lng: null,
    nearby: [],
    highlights: [],
    display_order: 0,
    is_published: false,
  };
  return (
    <div className="mx-auto max-w-4xl">
      <Link href="/admin/sightseeing" className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Sightseeing
      </Link>
      <PageHeader title="New destination" description="New destinations start hidden — publish when the details are checked." />
      <DestinationForm initial={blank} isNew />
    </div>
  );
}
