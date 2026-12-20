"use client";

import { useState } from "react";
import { ArrowLeft, ArrowRight, Eye } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { formatDateKey, formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";
import { CheckList, Field, FutureOnlyNote, SimpleSelect, SubmitButton, toNum, useRunner, WeekdayPicker } from "@/features/admin/fleet/kit";
import { CALENDAR_CATEGORIES, CATEGORY_LABEL } from "./mappers";
import type { PricingVehicleRow } from "./queries";
import { applyBulkUpdate, previewBulkUpdate, type BulkPreviewRow } from "./actions";

const MODES = [
  { value: "fixed", label: "Set a fixed price (₹)" },
  { value: "percent", label: "Change by percent (%)" },
  { value: "flat", label: "Change by amount (₹)" },
];

export function BulkUpdateDialog({
  vehicles,
  initialVehicleIds,
  selectedDates,
  defaultFrom,
  defaultTo,
  onClose,
}: {
  vehicles: PricingVehicleRow[];
  initialVehicleIds: string[];
  selectedDates: string[];
  defaultFrom: string;
  defaultTo: string;
  onClose: (published: boolean) => void;
}) {
  const [useSelected, setUseSelected] = useState(selectedDates.length > 0);
  const [ids, setIds] = useState(initialVehicleIds);
  const [from, setFrom] = useState(defaultFrom);
  const [to, setTo] = useState(defaultTo);
  const [weekdays, setWeekdays] = useState<number[]>([]);
  const [mode, setMode] = useState("percent");
  const [value, setValue] = useState("");
  const [category, setCategory] = useState("keep");
  const [label, setLabel] = useState("");
  const [promotion, setPromotion] = useState("");
  const [preview, setPreview] = useState<BulkPreviewRow[] | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const { pending, run } = useRunner();

  const payload = () => ({
    vehicle_ids: ids,
    dates: useSelected ? selectedDates : undefined,
    from: useSelected ? undefined : from,
    to: useSelected ? undefined : to,
    weekdays,
    mode,
    value: toNum(value) ?? Number.NaN,
    category,
    label,
    promotion,
  });

  function doPreview() {
    if (toNum(value) === null) {
      setErrors({ value: "Enter a value" });
      return;
    }
    run(
      async () => {
        const res = await previewBulkUpdate(payload());
        setErrors(res.ok ? {} : (res.fieldErrors ?? {}));
        return res;
      },
      { success: false, onSuccess: setPreview },
    );
  }

  function publish() {
    run(() => applyBulkUpdate(payload()), {
      success: false,
      onSuccess: (n) => {
        toast.success(`${n} price${n === 1 ? "" : "s"} published. New quotations use them right away.`);
        onClose(true);
      },
    });
  }

  const changed = preview?.filter((r) => r.new_price !== r.old_price).length ?? 0;
  const vehicleCount = new Set(preview?.map((r) => r.vehicle_id)).size;
  const dateCount = new Set(preview?.map((r) => r.date)).size;

  return (
    <Dialog open onOpenChange={(o) => !o && onClose(false)}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{preview ? "Review price changes" : "Bulk price update"}</DialogTitle>
          <DialogDescription>
            {preview
              ? `${preview.length} prices across ${dateCount} date${dateCount === 1 ? "" : "s"} and ${vehicleCount} vehicle${vehicleCount === 1 ? "" : "s"}. Nothing is published until you confirm.`
              : "Changes are calculated from each date's current effective price and saved as calendar prices."}
          </DialogDescription>
        </DialogHeader>

        {!preview ? (
          <div className="grid max-h-[62vh] gap-4 overflow-y-auto px-0.5">
            <Field label="Vehicles" error={errors.vehicle_ids}>
              <CheckList options={vehicles.map((v) => ({ value: v.id, label: v.name, hint: formatINR(v.base_daily_rate) }))} value={ids} onChange={setIds} />
            </Field>

            <div className="space-y-2">
              {selectedDates.length > 0 && (
                <div className="flex gap-1 rounded-lg bg-muted p-1 text-sm w-fit">
                  <button type="button" className={cn("rounded-md px-3 py-1", useSelected && "bg-background font-medium shadow-sm")} onClick={() => setUseSelected(true)}>
                    {selectedDates.length} selected dates
                  </button>
                  <button type="button" className={cn("rounded-md px-3 py-1", !useSelected && "bg-background font-medium shadow-sm")} onClick={() => setUseSelected(false)}>
                    Date range
                  </button>
                </div>
              )}
              {useSelected ? (
                <p className="text-xs text-muted-foreground">{selectedDates.map((d) => formatDateKey(d, { day: "numeric", month: "short" })).join(", ")}</p>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="From" htmlFor="b-from" error={errors.from}>
                    <Input id="b-from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
                  </Field>
                  <Field label="To" htmlFor="b-to" error={errors.to}>
                    <Input id="b-to" type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} />
                  </Field>
                </div>
              )}
              <Field label="Only on these weekdays" hint={weekdays.length ? undefined : "No days selected = every day"}>
                <WeekdayPicker value={weekdays} onChange={setWeekdays} />
              </Field>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Change">
                <SimpleSelect value={mode} onChange={setMode} options={MODES} />
              </Field>
              <Field
                label={mode === "fixed" ? "New price (₹)" : mode === "percent" ? "Percent (+ / −)" : "Amount (₹, + / −)"}
                htmlFor="b-value"
                error={errors.value}
                hint={mode === "percent" ? "e.g. 20 for +20%, -10 for a 10% discount" : mode === "flat" ? "e.g. 100 or -50" : undefined}
              >
                <Input id="b-value" type="number" value={value} onChange={(e) => setValue(e.target.value)} inputMode="decimal" />
              </Field>
              <Field label="Category">
                <SimpleSelect
                  value={category}
                  onChange={setCategory}
                  options={[{ value: "keep", label: "Keep current category" }, ...CALENDAR_CATEGORIES.map((c) => ({ value: c, label: CATEGORY_LABEL[c] ?? c }))]}
                />
              </Field>
              <Field label="Label" htmlFor="b-label" hint="Optional, e.g. “Long weekend”">
                <Input id="b-label" value={label} maxLength={60} onChange={(e) => setLabel(e.target.value)} />
              </Field>
              <Field label="Promotion text" htmlFor="b-promo" className="sm:col-span-2" hint="Optional customer-facing note">
                <Input id="b-promo" value={promotion} maxLength={120} onChange={(e) => setPromotion(e.target.value)} />
              </Field>
            </div>
            <FutureOnlyNote />
          </div>
        ) : (
          <div className="space-y-3">
            <div className="max-h-[52vh] overflow-y-auto rounded-lg border">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-muted text-xs text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2 text-left font-medium">Date</th>
                    <th className="px-3 py-2 text-left font-medium">Vehicle</th>
                    <th className="px-3 py-2 text-right font-medium">Current</th>
                    <th className="px-3 py-2 text-right font-medium">New</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {preview.map((r) => {
                    const diff = r.new_price - r.old_price;
                    return (
                      <tr key={`${r.vehicle_id}-${r.date}`} className={cn(diff === 0 && "text-muted-foreground")}>
                        <td className="px-3 py-1.5 whitespace-nowrap">{formatDateKey(r.date)}</td>
                        <td className="max-w-40 truncate px-3 py-1.5">{r.vehicle_name}</td>
                        <td className="px-3 py-1.5 text-right tabular">
                          {formatINR(r.old_price)}
                          <span className="ml-1 text-[10px] text-muted-foreground">{r.old_source === "calendar" ? "custom" : r.old_source}</span>
                        </td>
                        <td className="px-3 py-1.5 text-right tabular font-medium">
                          <ArrowRight className="mr-1 inline size-3 text-muted-foreground" />
                          {formatINR(r.new_price)}
                          {diff !== 0 && (
                            <span className={cn("ml-1 text-[11px]", diff > 0 ? "text-coral" : "text-primary")}>
                              {diff > 0 ? "+" : "−"}
                              {formatINR(Math.abs(diff))}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="text-xs text-muted-foreground">
              {changed} of {preview.length} prices change. All {preview.length} dates are saved as calendar prices so later rule edits won&apos;t move them.
            </p>
            <FutureOnlyNote />
          </div>
        )}

        <DialogFooter>
          {preview ? (
            <>
              <Button variant="outline" onClick={() => setPreview(null)} disabled={pending}>
                <ArrowLeft /> Back
              </Button>
              <SubmitButton pending={pending} onClick={publish}>
                Publish {preview.length} prices
              </SubmitButton>
            </>
          ) : (
            <>
              <Button variant="outline" onClick={() => onClose(false)}>
                Cancel
              </Button>
              <SubmitButton pending={pending} onClick={doPreview} disabled={!ids.length}>
                <Eye /> Preview changes
              </SubmitButton>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
