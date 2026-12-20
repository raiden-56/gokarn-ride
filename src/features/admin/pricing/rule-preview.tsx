"use client";

import { useState } from "react";
import { Pin } from "lucide-react";
import { formatDateKey, formatINR } from "@/lib/format";
import { addDaysToKey } from "@/lib/time";
import { cn } from "@/lib/utils";
import { resolveDailyRate, ruleIsLive } from "@/features/pricing/engine";
import type { CalendarEntry, PricingRule } from "@/features/pricing/types";
import { SimpleSelect } from "@/features/admin/fleet/kit";
import { toPricingVehicle } from "./mappers";
import type { PricingVehicleRow } from "./queries";

/**
 * Next 30 days of prices for one vehicle with and without a rule, computed
 * with the same engine as customer quotations. The rule under preview is
 * evaluated with preview=true so drafts and scheduled rules can be checked
 * before they go live; every other rule is evaluated exactly as live.
 */
export function RulePreview({
  rule,
  allRules,
  vehicles,
  calendar,
  today,
  days = 30,
}: {
  rule: PricingRule;
  allRules: PricingRule[];
  vehicles: PricingVehicleRow[];
  calendar: CalendarEntry[];
  today: string;
  days?: number;
}) {
  const [vehicleId, setVehicleId] = useState(rule.vehicle_id ?? vehicles[0]?.id ?? "");
  const [now] = useState(() => new Date());
  const row = vehicles.find((v) => v.id === (rule.vehicle_id ?? vehicleId)) ?? vehicles[0];
  if (!row) return <p className="text-sm text-muted-foreground">Add a vehicle to preview prices.</p>;
  const v = toPricingVehicle(row);

  const others = allRules.filter((r) => r.id !== rule.id && ruleIsLive(r, now));
  const candidate: PricingRule = { ...rule, is_active: true, status: rule.status === "archived" ? "draft" : rule.status };
  const withRules = [...others, candidate];

  const vehicleSelect = !rule.vehicle_id && vehicles.length > 1 && (
    <SimpleSelect size="sm" className="w-52" value={vehicleId} onChange={setVehicleId} options={vehicles.map((x) => ({ value: x.id, label: x.name }))} />
  );

  if (rule.rule_type === "duration_discount") {
    const n = Math.max(rule.min_days ?? 2, 1);
    let sum = 0;
    for (let i = 0; i < n; i++) sum += resolveDailyRate(v, addDaysToKey(today, i + 1), others, calendar, now).rate;
    const discount = Math.round(rule.adjustment === "percent" ? (sum * Math.abs(rule.value)) / 100 : Math.abs(rule.value));
    return (
      <div className="space-y-3">
        {vehicleSelect}
        <div className="rounded-lg border bg-background p-3 text-sm">
          <p>
            Example: a {n}-day rental of <strong>{v.name}</strong> starting tomorrow
          </p>
          <dl className="mt-2 space-y-1">
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Daily prices added up</dt>
              <dd className="tabular">{formatINR(sum)}</dd>
            </div>
            <div className="flex justify-between text-primary">
              <dt>{rule.name || "Duration discount"}</dt>
              <dd className="tabular">− {formatINR(discount)}</dd>
            </div>
            <div className="flex justify-between border-t pt-1 font-semibold">
              <dt>Rental total</dt>
              <dd className="tabular">{formatINR(sum - discount)}</dd>
            </div>
          </dl>
          <p className="mt-2 text-xs text-muted-foreground">
            Applies to rentals of {n}+ days. If a weekly/monthly package saves more, the package is used instead of this discount.
          </p>
        </div>
      </div>
    );
  }

  const rows = Array.from({ length: days }, (_, i) => {
    const d = addDaysToKey(today, i);
    const before = resolveDailyRate(v, d, others, calendar, now);
    const after = resolveDailyRate(v, d, withRules, calendar, now, true);
    return { d, before, after, applies: after.source === "rule" && after.rule_name === candidate.name && before.rule_name !== candidate.name };
  });
  const changed = rows.filter((r) => r.after.rate !== r.before.rate);
  const masked = rows.filter((r) => r.before.source === "calendar");
  const avg = changed.length ? Math.round(changed.reduce((n, r) => n + (r.after.rate - r.before.rate), 0) / changed.length) : 0;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {vehicleSelect || <p className="text-sm font-medium">{v.name}</p>}
        <p className="text-xs text-muted-foreground">
          Changes {changed.length} of {days} days{changed.length ? ` · average ${avg >= 0 ? "+" : "−"}${formatINR(Math.abs(avg))}` : ""}
          {masked.length ? ` · ${masked.length} custom calendar days unaffected` : ""}
        </p>
      </div>
      <div className="max-h-72 overflow-y-auto rounded-lg border">
        <table className="w-full text-sm">
          <thead className="sticky top-0 bg-muted text-xs text-muted-foreground">
            <tr>
              <th className="px-3 py-1.5 text-left font-medium">Date</th>
              <th className="px-3 py-1.5 text-right font-medium">Without rule</th>
              <th className="px-3 py-1.5 text-right font-medium">With rule</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map(({ d, before, after }) => {
              const diff = after.rate - before.rate;
              return (
                <tr key={d} className={cn(diff === 0 && "text-muted-foreground")}>
                  <td className="px-3 py-1.5 whitespace-nowrap">
                    {formatDateKey(d)}
                    {before.source === "calendar" && <Pin className="ml-1 inline size-3 text-primary" aria-label="Custom calendar price" />}
                  </td>
                  <td className="px-3 py-1.5 text-right tabular">
                    {formatINR(before.rate)}
                    {before.rule_name && before.source === "rule" && <span className="ml-1 hidden text-[10px] sm:inline">{before.rule_name}</span>}
                  </td>
                  <td className={cn("px-3 py-1.5 text-right tabular", diff !== 0 && "font-semibold")}>
                    {formatINR(after.rate)}
                    {diff !== 0 && (
                      <span className={cn("ml-1 text-[11px]", diff > 0 ? "text-coral" : "text-primary")}>
                        {diff > 0 ? "+" : "−"}
                        {Math.abs(diff)}
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
