import { requireRole } from "@/lib/auth";
import { PageHeader } from "@/components/admin/page-header";
import { PricingNav } from "@/features/admin/pricing/pricing-nav";

export default async function PricingLayout({ children }: LayoutProps<"/admin/pricing">) {
  await requireRole("admin", "/admin/pricing");
  return (
    <>
      <PageHeader
        title="Dynamic Pricing"
        description="Daily prices, seasonal rules, delivery fees and extras. Customers always see the price calculated from these settings."
      />
      <PricingNav />
      {children}
    </>
  );
}
