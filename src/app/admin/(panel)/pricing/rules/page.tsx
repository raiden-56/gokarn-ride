import { requireRole } from "@/lib/auth";
import { Panel } from "@/components/admin/page-header";
import { addDaysToKey, todayKey } from "@/lib/time";
import { loadAllRules, loadPricingData } from "@/features/admin/pricing/queries";
import { RulesManager } from "@/features/admin/pricing/rules-manager";
import { PrecedenceNote } from "@/features/admin/pricing/precedence-note";

export const metadata = { title: "Pricing rules" };

export default async function PricingRulesPage() {
  await requireRole("admin", "/admin/pricing/rules");
  const today = todayKey();
  const [rules, data] = await Promise.all([loadAllRules(), loadPricingData(today, addDaysToKey(today, 45))]);
  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
      <RulesManager rules={rules} vehicles={data.vehicles} calendar={data.calendar} today={today} />
      <aside className="space-y-4">
        <Panel title="Precedence">
          <PrecedenceNote />
        </Panel>
        <Panel title="Tips">
          <ul className="space-y-2 text-sm text-muted-foreground">
            <li>Save a rule as a <strong className="text-foreground">draft</strong> and preview it before publishing.</li>
            <li>Use <strong className="text-foreground">Go live from</strong> to schedule a seasonal price in advance.</li>
            <li>Weekend and festival rules can overlap — the higher priority wins on shared dates.</li>
            <li>For one-off dates, a custom price in the calendar is quicker than a rule.</li>
          </ul>
        </Panel>
      </aside>
    </div>
  );
}
