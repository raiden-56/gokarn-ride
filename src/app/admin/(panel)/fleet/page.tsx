import Link from "next/link";
import { Bike, Plus } from "lucide-react";
import { hasMinRole, requireRole } from "@/lib/auth";
import { PageHeader, StatCard } from "@/components/admin/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { buttonVariants } from "@/components/ui/button";
import { getFleetOverview } from "@/features/admin/fleet/queries";
import { VehicleList } from "@/features/admin/fleet/vehicle-list";
import { cn } from "@/lib/utils";
import type { UnitStatus } from "@/types/db";

export const metadata = { title: "My Fleet" };

export default async function FleetPage({ searchParams }: PageProps<"/admin/fleet">) {
  const user = await requireRole("staff", "/admin/fleet");
  const canEdit = hasMinRole(user, "admin");
  const sp = await searchParams;
  const archived = sp.view === "archived";
  const rows = await getFleetOverview({ archived });

  const totals: Record<UnitStatus, number> = { available: 0, held: 0, reserved: 0, rented: 0, maintenance: 0, inactive: 0 };
  let units = 0;
  for (const r of rows) {
    units += r.units;
    for (const [k, n] of Object.entries(r.statusCounts)) totals[k as UnitStatus] += n ?? 0;
  }

  return (
    <>
      <PageHeader
        title="My Fleet"
        description="Every scooter and bike you own — models, registered units, live status and today's price."
        actions={
          canEdit && (
            <Link href="/admin/fleet/new" className={buttonVariants()}>
              <Plus /> Add vehicle
            </Link>
          )
        }
      />

      {!archived && (
        <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <StatCard label="Units in fleet" value={units} hint={`${rows.length} models`} />
          <StatCard label="Available now" value={totals.available} tone="brand" />
          <StatCard label="Temporarily held" value={totals.held} hint="Awaiting advance" tone={totals.held ? "warning" : "default"} />
          <StatCard label="Reserved" value={totals.reserved} hint="Confirmed, upcoming" />
          <StatCard label="Out on rental" value={totals.rented} />
          <StatCard label="Maintenance / inactive" value={totals.maintenance + totals.inactive} tone={totals.maintenance ? "danger" : "default"} />
        </div>
      )}

      <div className="mb-4 flex items-center gap-1 rounded-lg bg-muted p-1 text-sm w-fit">
        <Link href="/admin/fleet" className={cn("rounded-md px-3 py-1", !archived ? "bg-background font-medium shadow-sm" : "text-muted-foreground")}>
          Active
        </Link>
        <Link
          href="/admin/fleet?view=archived"
          className={cn("rounded-md px-3 py-1", archived ? "bg-background font-medium shadow-sm" : "text-muted-foreground")}
        >
          Archived
        </Link>
      </div>

      {rows.length === 0 ? (
        <EmptyState
          icon={Bike}
          title={archived ? "No archived vehicles" : "No vehicles yet"}
          description={archived ? "Archived vehicles appear here." : "Add your first scooter model, then register its units."}
          action={
            canEdit && !archived ? (
              <Link href="/admin/fleet/new" className={buttonVariants()}>
                <Plus /> Add vehicle
              </Link>
            ) : undefined
          }
        />
      ) : (
        <VehicleList items={rows} canEdit={canEdit} />
      )}
    </>
  );
}
