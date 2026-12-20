"use client";

import { useState } from "react";
import { Eraser } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { formatDateKey, formatINR } from "@/lib/format";
import { dayOfWeek, todayKey } from "@/lib/time";
import { cn } from "@/lib/utils";
import type { CalendarEntry, PricingRule, PricingVehicle } from "@/features/pricing/types";
import { Field, FutureOnlyNote, SimpleSelect, SubmitButton, toNum, useRunner } from "@/features/admin/fleet/kit";
import { CALENDAR_CATEGORIES, CATEGORY_LABEL, effectiveRate } from "./mappers";
import { clearDayPrices, setDayPrice } from "./actions";

export function DayPriceDialog({
  date,
  vehicles,
  initialVehicleIds,
  rules,
  calendar,
  onClose,
}: {
  date: string;
  vehicles: PricingVehicle[];
  initialVehicleIds: string[];
  rules: PricingRule[];
  calendar: CalendarEntry[];
  onClose: () => void;
}) {
  const [now] = useState(() => new Date());
  const current = vehicles.map((v) => ({ v, r: effectiveRate(v, date, rules, calendar, now) }));
  const [ids, setIds] = useState<string[]>(initialVehicleIds);
  const first = current.find((c) => ids.includes(c.v.id));
  const existing = calendar.find((c) => c.date === date && ids.includes(c.vehicle_id));
  const weekend = [0, 5, 6].includes(dayOfWeek(date));
  const [price, setPrice] = useState(first ? String(first.r.rate) : "");
  const [category, setCategory] = useState<string>(existing?.category ?? (weekend ? "weekend" : "weekday"));
  const [label, setLabel] = useState(existing?.label ?? "");
  const [promotion, setPromotion] = useState(existing?.promotion ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const { pending, run } = useRunner();

  const withOverride = current.filter((c) => ids.includes(c.v.id) && c.r.source === "calendar");
  const isToday = date === todayKey();
  const allChecked = ids.length === vehicles.length;

  function publish() {
    run(
      async () => {
        const res = await setDayPrice({ vehicle_ids: ids, date, price: toNum(price) ?? -1, category, label, promotion });
        setErrors(res.ok ? {} : (res.fieldErrors ?? {}));
        return res;
      },
      { onSuccess: onClose },
    );
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>
            {formatDateKey(date, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
            {isToday && <span className="ml-2 text-sm font-normal text-primary">today</span>}
          </DialogTitle>
          <DialogDescription>Set a custom daily price for this date. It overrides pricing rules and the base rate.</DialogDescription>
        </DialogHeader>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-foreground/80">Vehicles</p>
            {vehicles.length > 1 && (
              <button type="button" className="text-xs text-primary underline-offset-2 hover:underline" onClick={() => setIds(allChecked ? [] : vehicles.map((v) => v.id))}>
                {allChecked ? "Clear all" : "Select all"}
              </button>
            )}
          </div>
          <ul className="max-h-52 divide-y overflow-y-auto rounded-lg border">
            {current.map(({ v, r }) => {
              const on = ids.includes(v.id);
              return (
                <li key={v.id}>
                  <label className={cn("flex cursor-pointer items-center gap-2.5 px-3 py-2 text-sm", on && "bg-primary/5")}>
                    <input
                      type="checkbox"
                      className="size-4 accent-[var(--color-primary)]"
                      checked={on}
                      onChange={() => setIds(on ? ids.filter((x) => x !== v.id) : [...ids, v.id])}
                    />
                    <span className="min-w-0 flex-1 truncate">{v.name}</span>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {r.source === "calendar" ? "Custom" : r.source === "rule" ? (r.rule_name ?? "Rule") : "Base"}
                    </span>
                    <span className="w-16 shrink-0 text-right font-medium tabular">{formatINR(r.rate)}</span>
                  </label>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="New daily price (₹)" htmlFor="d-price" error={errors.price}>
            <Input id="d-price" type="number" min={0} inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value)} autoFocus className="text-base font-semibold" />
          </Field>
          <Field label="Pricing category">
            <SimpleSelect value={category} onChange={setCategory} options={CALENDAR_CATEGORIES.map((c) => ({ value: c, label: CATEGORY_LABEL[c] ?? c }))} />
          </Field>
          <Field label="Label" htmlFor="d-label" hint="Shown to staff and in quotations, e.g. “Christmas peak”">
            <Input id="d-label" value={label} maxLength={60} onChange={(e) => setLabel(e.target.value)} />
          </Field>
          <Field label="Promotion text" htmlFor="d-promo" hint="Optional customer-facing note">
            <Input id="d-promo" value={promotion} maxLength={120} onChange={(e) => setPromotion(e.target.value)} placeholder="Early bird offer" />
          </Field>
        </div>
        <FutureOnlyNote />

        <DialogFooter className="sm:justify-between">
          {withOverride.length > 0 ? (
            <Button
              variant="ghost"
              disabled={pending}
              onClick={() => run(() => clearDayPrices({ vehicle_ids: withOverride.map((c) => c.v.id), dates: [date] }), { onSuccess: onClose })}
            >
              <Eraser /> Clear custom price ({withOverride.length})
            </Button>
          ) : (
            <span />
          )}
          <div className="flex flex-col-reverse gap-2 sm:flex-row">
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <SubmitButton pending={pending} disabled={!ids.length || toNum(price) === null} onClick={publish}>
              Publish price{ids.length > 1 ? ` for ${ids.length} vehicles` : ""}
            </SubmitButton>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
