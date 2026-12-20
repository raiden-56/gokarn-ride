import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { BookingStatus, PaymentStatus } from "@/types/db";

export interface PassCheckIn {
  id: string;
  reference: string;
  status: BookingStatus;
  payment_status: PaymentStatus;
  pickup_at: string;
  return_at: string;
  pickup_mode: "shop" | "delivery";
  total_amount: number;
  amount_paid: number;
  deposit_amount: number;
  customer_snapshot: { full_name?: string; phone?: string } | null;
  vehicle: { name: string } | null;
  unit: { registration_number: string; nickname: string } | null;
  customer: { full_name: string; phone: string; verification_status: string; is_blocked: boolean } | null;
  deposit: { amount_required: number; amount_collected: number } | { amount_required: number; amount_collected: number }[] | null;
}

const SELECT =
  "id,reference,status,payment_status,pickup_at,return_at,pickup_mode,total_amount,amount_paid,deposit_amount,customer_snapshot," +
  "vehicle:vehicles!bookings_vehicle_id_fkey(name),unit:fleet_units!bookings_unit_id_fkey(registration_number,nickname)," +
  "customer:customers!bookings_customer_id_fkey(full_name,phone,verification_status,is_blocked)," +
  "deposit:security_deposits(amount_required,amount_collected)";

/** Reads the booking behind a pass with the signed-in staff member's own session (RLS applies). */
export async function getPassCheckIn(token: string): Promise<PassCheckIn | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("bookings").select(SELECT).eq("pass_token", token).maybeSingle();
  return (data as unknown as PassCheckIn | null) ?? null;
}
