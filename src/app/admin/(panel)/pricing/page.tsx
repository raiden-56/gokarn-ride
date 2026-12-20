import Link from "next/link";
import { Tags } from "lucide-react";
import { hasMinRole, requireRole } from "@/lib/auth";
import { Panel } from "@/components/admin/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { addDaysToKey, todayKey } from "@/lib/time";
import { FutureOnlyNote } from "@/features/admin/fleet/kit";
import { loadPricingData } from "@/features/admin/pricing/queries";
import { PricingCalendar } from "@/features/admin/pricing/pricing-calendar";
import { BillingPolicyCard } from "@/features/admin/pricing/billing-policy-card";
import { PrecedenceNote } from "@/features/admin/pricing/precedence-note";

export const metadata = { title: "Dynamic Pricing" };

export default async function PricingCalendarPage({ searchParams }: PageProps<"/admin/pricing">) {
  const user = await requireRole("admin", "/admin/pricing");
  const sp = await searchParams;
  const today = todayKey();
  const month = typeof sp.month === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(sp.month) ? sp.month : today.slice(0, 7);
  const [y, m] = month.split("-").map(Number);
  const monthStart = `${month}-01`;
  const monthEnd = addDaysToKey(`${m === 12 ? y + 1 : y}-${String(m === 12 ? 1 : m + 1).padStart(2, "0")}-01`, -1);
  const tomorrow = addDaysToKey(today, 1);
  // Include today/tomorrow so the quick actions show correct current prices from any month.
  const from = monthStart < today ? monthStart : today;
  const to = monthEnd > tomorrow ? monthEnd : tomorrow;

  const { vehicles, rules, calendar } = await loadPricingData(from, to);
  const requested = typeof sp.vehicle === "string" ? sp.vehicle : "all";
  const selected = requested === "all" || vehicles.some((v) => v.id === requested) ? requested : "all";

  if (vehicles.length === 0) {
    return (
      <EmptyState
        icon={Tags}
        title="No vehicles to price yet"
        description="Add a vehicle in My Fleet first — its base daily rate is the starting point for every price."
        action={
          <Link href="/admin/fleet/new" className="text-sm font-medium text-primary underline">
            Add a vehicle
          </Link>
        }
      />
    );
  }

  return (
    <div className="space-y-6">
      <FutureOnlyNote />
      <PricingCalendar vehicles={vehicles} rules={rules} calendar={calendar} month={month} selected={selected} today={today} />
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="How a day's price is chosen">
          <PrecedenceNote />
        </Panel>
        <BillingPolicyCard canEditSettings={hasMinRole(user, "super_admin")} />
      </div>
    </div>
  );
}
