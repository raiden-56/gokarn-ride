import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/admin/page-header";
import { RouteForm } from "@/features/admin/content/route-form";
import type { Destination, SightseeingRoute } from "@/types/db";

export const metadata = { title: "New route" };

export default async function NewRoutePage() {
  await requireRole("admin", "/admin/sightseeing/routes/new");
  const supabase = await createClient();
  const { data } = await supabase.from("destinations").select("slug, name, access_type").order("display_order");
  const blank: SightseeingRoute = {
    id: crypto.randomUUID(),
    slug: "",
    title: "",
    duration: "one_day",
    summary: "",
    hero_image_url: "",
    stops: [],
    total_distance_km: null,
    tips: [],
    display_order: 0,
    is_published: false,
  };
  return (
    <div className="mx-auto max-w-4xl">
      <Link href="/admin/sightseeing?tab=routes" className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Routes
      </Link>
      <PageHeader title="New route" description="New routes start hidden — publish when the itinerary is checked." />
      <RouteForm initial={blank} isNew destinations={(data ?? []) as Pick<Destination, "slug" | "name" | "access_type">[]} />
    </div>
  );
}
