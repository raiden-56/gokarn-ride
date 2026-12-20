import Link from "next/link";
import { Settings } from "lucide-react";
import { Panel } from "@/components/admin/page-header";
import { buttonVariants } from "@/components/ui/button";
import { formatINR } from "@/lib/format";
import { loadBillingSettings } from "./queries";

const BILLING_MODE = { rolling_24h: "Rolling 24-hour days from pickup", calendar_day: "Calendar days (return cut-off)" } as const;
const PARTIAL_MODE = { full_day: "Charged as a full day", hourly: "Charged hourly", half_day: "Charged as a half day" } as const;

export async function BillingPolicyCard({ canEditSettings }: { canEditSettings: boolean }) {
  const s = await loadBillingSettings();
  if (!s) return null;
  const rows: [string, string][] = [
    ["Billing", BILLING_MODE[s.billing_mode]],
    ["Grace period", `${s.grace_minutes} min`],
    ["Partial days", PARTIAL_MODE[s.partial_day_mode] + (s.partial_day_mode === "half_day" ? ` (≤ ${s.half_day_max_hours} h)` : "")],
    ...(s.billing_mode === "calendar_day" ? ([["Return cut-off", String(s.calendar_day_cutoff).slice(0, 5)]] as [string, string][]) : []),
    ["Minimum rental", `${s.min_rental_hours} h · max ${s.max_rental_days} days`],
    ["Late fee", Number(s.late_fee_per_hour) > 0 ? `${formatINR(s.late_fee_per_hour)}/h${s.late_fee_cap_per_day ? `, max ${formatINR(s.late_fee_cap_per_day)}/day` : ""}` : "None"],
    ["Advance to confirm", `${Number(s.advance_percent)}%${Number(s.advance_min_amount) > 0 ? ` (min ${formatINR(s.advance_min_amount)})` : ""}`],
    ["Security deposit", "Set per vehicle in My Fleet"],
    ["Turnaround between rentals", `${s.turnaround_minutes} min`],
  ];
  return (
    <Panel
      title="Billing policy"
      description="How rental days are counted in every quotation."
      actions={
        canEditSettings ? (
          <Link href="/admin/settings" className={buttonVariants({ variant: "ghost", size: "sm" })}>
            <Settings /> Edit
          </Link>
        ) : undefined
      }
    >
      <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
        {rows.map(([k, v]) => (
          <div key={k} className="flex justify-between gap-3 border-b border-dashed pb-1.5 last:border-0 sm:block sm:border-0 sm:pb-0">
            <dt className="text-xs text-muted-foreground">{k}</dt>
            <dd className="text-right font-medium sm:text-left">{v}</dd>
          </div>
        ))}
      </dl>
      {!canEditSettings && <p className="mt-3 text-xs text-muted-foreground">Billing settings are managed by the super admin in Business settings.</p>}
    </Panel>
  );
}
