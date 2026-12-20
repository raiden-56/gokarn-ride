import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader, StatCard } from "@/components/admin/page-header";
import { LinkTabs } from "@/features/admin/content/link-tabs";
import { ReviewsManager, Stars, type ReviewRow } from "@/features/admin/content/reviews-manager";
import type { Review } from "@/types/db";

export const metadata = { title: "Reviews" };

type Row = Review & { vehicles: { name: string } | null };

export default async function ReviewsPage({ searchParams }: PageProps<"/admin/reviews">) {
  await requireRole("admin", "/admin/reviews");
  const sp = await searchParams;
  const view = sp.view === "published" ? "published" : sp.view === "all" ? "all" : "queue";
  const supabase = await createClient();
  const [{ data }, { data: vehicles }] = await Promise.all([
    supabase.from("reviews").select("*, vehicles(name)").order("submitted_at", { ascending: false }).limit(500),
    supabase.from("vehicles").select("id, name").is("archived_at", null).order("display_order"),
  ]);
  const all: ReviewRow[] = ((data ?? []) as Row[]).map(({ vehicles: v, ...r }) => ({ ...r, vehicle_name: v?.name ?? null }));
  const published = all.filter((r) => r.is_published);
  const queue = all.filter((r) => !r.is_published);
  const avg = published.length ? published.reduce((n, r) => n + r.rating, 0) / published.length : 0;
  // Unpublished submissions first, newest first within each group.
  const list = view === "queue" ? queue : view === "published" ? published : [...queue, ...published];

  return (
    <>
      <PageHeader title="Reviews" description="Moderate customer reviews before they appear on the website. Only genuine reviews — never invent or alter them." />
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="Average rating (published)"
          value={published.length ? avg.toFixed(1) : "—"}
          hint={published.length ? <Stars rating={Math.round(avg)} /> : "No published reviews yet"}
          tone="brand"
        />
        <StatCard label="Published reviews" value={published.length} />
        <StatCard label="Awaiting moderation" value={queue.length} tone={queue.length ? "warning" : "default"} />
        <StatCard label="Verified customers" value={all.filter((r) => r.is_verified).length} hint="Across all reviews" />
      </div>
      <LinkTabs
        active={view}
        tabs={[
          { key: "queue", label: "Moderation queue", href: "/admin/reviews", count: queue.length },
          { key: "published", label: "Published", href: "/admin/reviews?view=published", count: published.length },
          { key: "all", label: "All", href: "/admin/reviews?view=all", count: all.length },
        ]}
      />
      <ReviewsManager reviews={list} vehicles={(vehicles ?? []) as { id: string; name: string }[]} />
    </>
  );
}
