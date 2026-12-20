import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { PageHeader } from "@/components/admin/page-header";
import { getCategories } from "@/features/admin/fleet/queries";
import { VehicleForm } from "@/features/admin/fleet/vehicle-form";

export const metadata = { title: "Add vehicle" };

export default async function NewVehiclePage() {
  await requireRole("admin", "/admin/fleet/new");
  const categories = await getCategories();
  return (
    <div className="mx-auto max-w-4xl">
      <Link href="/admin/fleet" className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> My Fleet
      </Link>
      <PageHeader title="Add vehicle" description="Create the model listing first. You can add photos and registered units right after saving." />
      <VehicleForm categories={categories} canEdit />
    </div>
  );
}
