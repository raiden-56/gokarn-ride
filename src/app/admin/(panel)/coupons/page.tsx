import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/admin/page-header";
import { CouponsManager } from "@/features/admin/coupons/coupons-manager";
import type { CouponRow } from "@/types/db";

export const metadata = { title: "Coupons" };

export default async function CouponsPage() {
  await requireRole("admin", "/admin/coupons");
  const supabase = await createClient();
  const [coupons, vehicles] = await Promise.all([
    supabase.from("coupons").select("*").order("is_active", { ascending: false }).order("created_at", { ascending: false }),
    supabase.from("vehicles").select("id,name").is("archived_at", null).order("display_order").order("name"),
  ]);
  return (
    <>
      <PageHeader title="Coupons" description="Discount codes for the rental amount. Changes apply to new quotations only." />
      <CouponsManager coupons={(coupons.data ?? []) as CouponRow[]} vehicles={(vehicles.data ?? []) as { id: string; name: string }[]} />
    </>
  );
}
