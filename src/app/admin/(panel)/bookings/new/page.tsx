import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Bike } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { PageHeader } from "@/components/admin/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { todayKey } from "@/lib/time";
import { getBusinessSettings, getVehicleOptions } from "@/features/admin/ops/queries";
import { ManualBookingForm } from "@/features/admin/ops/components/manual-booking-form";

export const metadata: Metadata = { title: "New booking" };

export default async function NewBookingPage() {
  await requireRole("admin", "/admin/bookings/new");
  const supabase = await createClient();
  const [vehicles, zones, extras, settings] = await Promise.all([
    getVehicleOptions(supabase),
    supabase.from("delivery_zones").select("id, name, delivery_fee, collection_fee").eq("is_active", true).order("sort_order"),
    supabase.from("rental_extras").select("id, name, price, per_day, max_quantity").eq("is_active", true).order("sort_order"),
    getBusinessSettings(supabase),
  ]);

  return (
    <div>
      <Link href="/admin/bookings" className="mb-3 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-3.5" /> Bookings
      </Link>
      <PageHeader title="New booking" description="For phone, WhatsApp and walk-in customers. Priced by the same engine as the website." />
      {vehicles.length === 0 ? (
        <EmptyState
          icon={Bike}
          title="Add a vehicle first"
          description="Bookings need at least one vehicle in your fleet."
          action={
            <Link href="/admin/fleet/new" className={buttonVariants({ size: "sm" })}>
              Add a vehicle
            </Link>
          }
        />
      ) : (
        <ManualBookingForm
          vehicles={vehicles}
          zones={(zones.data ?? []).map((z) => ({ id: z.id as string, name: z.name as string, delivery_fee: Number(z.delivery_fee), collection_fee: Number(z.collection_fee) }))}
          extras={(extras.data ?? []).map((e) => ({ id: e.id as string, name: e.name as string, price: Number(e.price), per_day: !!e.per_day, max_quantity: Number(e.max_quantity) }))}
          slots={settings.delivery_slots ?? []}
          today={todayKey()}
          holdHours={settings.hold_expiry_hours}
        />
      )}
    </div>
  );
}
