import Link from "next/link";
import { Plus } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/admin/page-header";
import { buttonVariants } from "@/components/ui/button";
import { LinkTabs } from "@/features/admin/content/link-tabs";
import { DestinationsList, RoutesList } from "@/features/admin/content/sightseeing-lists";
import type { Destination, SightseeingRoute } from "@/types/db";

export const metadata = { title: "Sightseeing" };

export default async function SightseeingPage({ searchParams }: PageProps<"/admin/sightseeing">) {
  await requireRole("admin", "/admin/sightseeing");
  const sp = await searchParams;
  const tab = sp.tab === "routes" ? "routes" : "destinations";
  const supabase = await createClient();
  const [destinations, routes] = await Promise.all([
    supabase
      .from("destinations")
      .select("id, slug, name, category, hero_image_url, access_type, scooter_accessible, distance_km, is_published, display_order")
      .order("display_order")
      .order("name"),
    supabase.from("sightseeing_routes").select("id, slug, title, duration, hero_image_url, stops, total_distance_km, is_published, display_order").order("display_order"),
  ]);
  const dests = (destinations.data ?? []) as Destination[];
  const rts = (routes.data ?? []) as SightseeingRoute[];

  return (
    <>
      <PageHeader
        title="Sightseeing"
        description="Destinations and scooter routes shown on the website. Use the arrows to change the order customers see."
        actions={
          <Link href={tab === "routes" ? "/admin/sightseeing/routes/new" : "/admin/sightseeing/destinations/new"} className={buttonVariants()}>
            <Plus /> {tab === "routes" ? "New route" : "New destination"}
          </Link>
        }
      />
      <LinkTabs
        active={tab}
        tabs={[
          { key: "destinations", label: "Destinations", href: "/admin/sightseeing", count: dests.length },
          { key: "routes", label: "Routes", href: "/admin/sightseeing?tab=routes", count: rts.length },
        ]}
      />
      {tab === "destinations" ? <DestinationsList items={dests} /> : <RoutesList items={rts} />}
    </>
  );
}
