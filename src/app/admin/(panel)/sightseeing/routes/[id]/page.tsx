import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/admin/page-header";
import { RouteForm } from "@/features/admin/content/route-form";
import type { Destination, SightseeingRoute } from "@/types/db";

export const metadata = { title: "Edit route" };

export default async function EditRoutePage({ params }: PageProps<"/admin/sightseeing/routes/[id]">) {
  const { id } = await params;
  await requireRole("admin", `/admin/sightseeing/routes/${id}`);
  if (!z.uuid().safeParse(id).success) notFound();
  const supabase = await createClient();
  const [{ data: route }, { data: dests }] = await Promise.all([
    supabase.from("sightseeing_routes").select("*").eq("id", id).maybeSingle<SightseeingRoute>(),
    supabase.from("destinations").select("slug, name, access_type").order("display_order"),
  ]);
  if (!route) notFound();
  return (
    <div className="mx-auto max-w-4xl">
      <Link href="/admin/sightseeing?tab=routes" className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Routes
      </Link>
      <PageHeader title={route.title} description={route.is_published ? "Published on the website." : "Hidden from the website."} />
      <RouteForm initial={{ ...route, stops: route.stops ?? [], tips: route.tips ?? [] }} isNew={false} destinations={(dests ?? []) as Pick<Destination, "slug" | "name" | "access_type">[]} />
    </div>
  );
}
