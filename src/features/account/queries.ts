import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { BookingStatus, PaymentStatus, PickupMode } from "@/types/db";

export interface CustomerBooking {
  id: string;
  reference: string;
  status: BookingStatus;
  payment_status: PaymentStatus;
  pickup_at: string;
  return_at: string;
  pickup_mode: PickupMode;
  total_amount: number;
  amount_paid: number;
  advance_required: number;
  hold_expires_at: string | null;
  created_at: string;
  vehicle: { name: string; slug: string; image: string | null } | null;
}

/**
 * Bookings linked to the signed-in customer's own customer record(s)
 * (customers.profile_id = auth.uid()). Runs as the user, so RLS applies;
 * the explicit customer filter keeps staff accounts from seeing everyone's bookings here.
 */
export async function getCustomerBookings(userId: string): Promise<CustomerBooking[]> {
  const supabase = await createClient();
  const { data: customers } = await supabase.from("customers").select("id").eq("profile_id", userId);
  const ids = (customers ?? []).map((c: { id: string }) => c.id);
  if (ids.length === 0) return [];

  const { data, error } = await supabase
    .from("bookings")
    .select(
      "id, reference, status, payment_status, pickup_at, return_at, pickup_mode, total_amount, amount_paid, advance_required, hold_expires_at, created_at, vehicle:vehicles(name, slug, images:vehicle_images(url, is_primary, sort_order))",
    )
    .in("customer_id", ids)
    .order("pickup_at", { ascending: false })
    .limit(100);
  if (error) throw new Error(error.message);

  type Row = Omit<CustomerBooking, "vehicle"> & {
    vehicle: { name: string; slug: string; images: { url: string; is_primary: boolean; sort_order: number }[] | null } | null;
  };
  return ((data ?? []) as unknown as Row[]).map((b) => {
    const imgs = [...(b.vehicle?.images ?? [])].sort((x, y) => Number(y.is_primary) - Number(x.is_primary) || x.sort_order - y.sort_order);
    return {
      ...b,
      total_amount: Number(b.total_amount),
      amount_paid: Number(b.amount_paid),
      advance_required: Number(b.advance_required),
      vehicle: b.vehicle ? { name: b.vehicle.name, slug: b.vehicle.slug, image: imgs[0]?.url ?? null } : null,
    };
  });
}
