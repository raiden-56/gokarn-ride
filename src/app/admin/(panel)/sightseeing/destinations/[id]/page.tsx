import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader, Panel } from "@/components/admin/page-header";
import { buttonVariants } from "@/components/ui/button";
import { DestinationForm } from "@/features/admin/content/destination-form";
import { DestinationImages } from "@/features/admin/content/destination-images";
import type { Destination, DestinationImage } from "@/types/db";

export const metadata = { title: "Edit destination" };

export default async function EditDestinationPage({ params }: PageProps<"/admin/sightseeing/destinations/[id]">) {
  const { id } = await params;
  await requireRole("admin", `/admin/sightseeing/destinations/${id}`);
  if (!z.uuid().safeParse(id).success) notFound();
  const supabase = await createClient();
  const [{ data: dest }, { data: images }] = await Promise.all([
    supabase.from("destinations").select("*").eq("id", id).maybeSingle<Destination>(),
    supabase.from("destination_images").select("*").eq("destination_id", id).order("sort_order"),
  ]);
  if (!dest) notFound();
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <Link href="/admin/sightseeing" className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" /> Sightseeing
        </Link>
        <PageHeader
          title={dest.name}
          description={dest.is_published ? "Published on the website." : "Hidden from the website."}
          actions={
            dest.is_published && (
              <Link href={`/explore/${dest.slug}`} target="_blank" className={buttonVariants({ variant: "outline" })}>
                View page <ExternalLink />
              </Link>
            )
          }
          className="mb-0"
        />
      </div>
      <DestinationForm initial={dest} isNew={false} />
      <Panel title="More photos" description="Shown as a gallery on the destination page, in this order.">
        <DestinationImages destinationId={dest.id} images={(images ?? []) as DestinationImage[]} />
      </Panel>
    </div>
  );
}
