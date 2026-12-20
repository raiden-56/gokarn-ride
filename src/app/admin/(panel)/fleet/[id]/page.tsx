import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink, Tags } from "lucide-react";
import { z } from "zod";
import { hasMinRole, requireRole } from "@/lib/auth";
import { PageHeader, Panel } from "@/components/admin/page-header";
import { Money } from "@/components/shared/money";
import { StatusBadge } from "@/components/shared/status-badge";
import { buttonVariants } from "@/components/ui/button";
import { getCategories, getVehicleDetail } from "@/features/admin/fleet/queries";
import { VehicleForm } from "@/features/admin/fleet/vehicle-form";
import { ImageManager } from "@/features/admin/fleet/image-manager";
import { UnitsManager } from "@/features/admin/fleet/units-manager";
import { CATEGORY_LABEL } from "@/features/admin/pricing/mappers";

export default async function VehicleDetailPage({ params }: PageProps<"/admin/fleet/[id]">) {
  const { id } = await params;
  const user = await requireRole("staff", `/admin/fleet/${id}`);
  if (!z.uuid().safeParse(id).success) notFound();
  const canEdit = hasMinRole(user, "admin");
  const [detail, categories] = await Promise.all([getVehicleDetail(id), getCategories()]);
  if (!detail) notFound();
  const { vehicle: v, images, units, today } = detail;

  return (
    <>
      <Link href="/admin/fleet" className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> My Fleet
      </Link>
      <PageHeader
        title={v.name}
        description={
          <span className="flex flex-wrap items-center gap-2">
            {v.archived_at ? (
              <StatusBadge tone="neutral">Archived</StatusBadge>
            ) : v.is_published ? (
              <StatusBadge tone="success">Published</StatusBadge>
            ) : (
              <StatusBadge tone="warning">Hidden from website</StatusBadge>
            )}
            {v.is_featured && <StatusBadge tone="gold">Featured</StatusBadge>}
            <span>
              Today <Money value={today.rate} className="font-medium text-foreground" /> · {CATEGORY_LABEL[today.category] ?? today.category}
              {today.rule_name ? ` (${today.rule_name})` : ""}
            </span>
          </span>
        }
        actions={
          <>
            {canEdit && (
              <Link href={`/admin/pricing?vehicle=${v.id}`} className={buttonVariants({ variant: "outline", size: "sm" })}>
                <Tags /> Pricing calendar
              </Link>
            )}
            {v.is_published && !v.archived_at && (
              <a href={`/scooters/${v.slug}`} target="_blank" rel="noreferrer" className={buttonVariants({ variant: "ghost", size: "sm" })}>
                <ExternalLink /> View on site
              </a>
            )}
          </>
        }
      />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_420px]">
        <div className="order-2 min-w-0 space-y-6 xl:order-1">
          <UnitsManager vehicleId={v.id} units={units} canEdit={canEdit} />
          <VehicleForm vehicle={v} categories={categories} canEdit={canEdit} />
        </div>
        <div className="order-1 space-y-6 xl:order-2">
          <ImageManager vehicleId={v.id} vehicleName={v.name} images={images} canEdit={canEdit} />
          {!canEdit && (
            <Panel title="View only">
              <p className="text-sm text-muted-foreground">Only admins can change vehicle details, prices and units.</p>
            </Panel>
          )}
        </div>
      </div>
    </>
  );
}
