"use client";

import { useState } from "react";
import { Archive, ArchiveRestore, Eye, MoreHorizontal, Pencil, Plus, Rocket, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { StatusBadge } from "@/components/shared/status-badge";
import { EmptyState } from "@/components/shared/empty-state";
import { formatDate, formatDateKey, formatDateTime, formatINR } from "@/lib/format";
import { localDateKey } from "@/lib/time";
import { cn } from "@/lib/utils";
import type { Tone } from "@/lib/status";
import type { CalendarEntry, PricingRule, PricingRuleType } from "@/features/pricing/types";
import type { PricingRuleRow } from "@/types/db";
import { ConfirmDialog, Field, FutureOnlyNote, SimpleSelect, SubmitButton, toNum, useRunner, WEEKDAYS, WeekdayPicker } from "@/features/admin/fleet/kit";
import { saveRule, setRuleActive, setRuleStatus } from "./actions";
import { toPricingRule } from "./mappers";
import type { PricingVehicleRow } from "./queries";
import { RulePreview } from "./rule-preview";

export const RULE_TYPE_LABEL: Record<PricingRuleType, string> = {
  weekday: "Weekday",
  weekend: "Weekend",
  day_of_week: "Day of week",
  holiday: "Holiday",
  festival: "Festival",
  long_weekend: "Long weekend",
  season: "Season",
  custom_range: "Custom date range",
  demand: "High demand",
  duration_discount: "Duration discount",
};

const DEFAULT_PRIORITY: Record<PricingRuleType, number> = {
  weekday: 5,
  weekend: 10,
  day_of_week: 10,
  season: 20,
  custom_range: 30,
  demand: 40,
  long_weekend: 45,
  holiday: 50,
  festival: 50,
  duration_discount: 0,
};

const NEEDS_DAYS: PricingRuleType[] = ["weekday", "weekend", "day_of_week"];
const NEEDS_RANGE: PricingRuleType[] = ["holiday", "festival", "long_weekend", "season", "custom_range"];

export function describeAdjustment(r: Pick<PricingRuleRow, "adjustment" | "value" | "rule_type" | "min_days">) {
  const v = Number(r.value);
  if (r.rule_type === "duration_discount") {
    const amt = r.adjustment === "percent" ? `${Math.abs(v)}%` : formatINR(Math.abs(v));
    return `${amt} off ${r.min_days ?? "?"}+ day rentals`;
  }
  if (r.adjustment === "fixed_price") return `${formatINR(v)} / day`;
  if (r.adjustment === "percent") return `${v >= 0 ? "+" : "−"}${Math.abs(v)}% of base`;
  return `${v >= 0 ? "+" : "−"}${formatINR(Math.abs(v))} on base`;
}

function ruleState(r: PricingRuleRow, now: Date): { label: string; tone: Tone } {
  if (r.status === "archived") return { label: "Archived", tone: "neutral" };
  if (r.status === "draft") return { label: "Draft", tone: "warning" };
  if (!r.is_active) return { label: "Paused", tone: "neutral" };
  if (new Date(r.effective_from) > now) return { label: `Scheduled ${formatDateTime(r.effective_from)}`, tone: "info" };
  if (r.end_date && r.end_date < localDateKey(now)) return { label: "Ended", tone: "neutral" };
  return { label: "Live", tone: "success" };
}

function whenText(r: PricingRuleRow) {
  const parts: string[] = [];
  if (r.start_date || r.end_date) {
    parts.push(
      r.start_date && r.end_date
        ? `${formatDateKey(r.start_date, { day: "numeric", month: "short", year: "numeric" })} – ${formatDateKey(r.end_date, { day: "numeric", month: "short", year: "numeric" })}`
        : r.start_date
          ? `From ${formatDate(r.start_date)}`
          : `Until ${formatDate(r.end_date)}`,
    );
  }
  if (r.days_of_week?.length) parts.push(r.days_of_week.map((d) => WEEKDAYS[d]).join(", "));
  return parts.join(" · ") || (r.rule_type === "duration_discount" ? "Any dates" : "Every day");
}

export function RulesManager({
  rules,
  vehicles,
  calendar,
  today,
}: {
  rules: PricingRuleRow[];
  vehicles: PricingVehicleRow[];
  calendar: CalendarEntry[];
  today: string;
}) {
  const [now] = useState(() => new Date());
  const { pending, run } = useRunner();
  const [editing, setEditing] = useState<PricingRuleRow | "new" | null>(null);
  const [previewing, setPreviewing] = useState<PricingRuleRow | null>(null);
  const [archiving, setArchiving] = useState<PricingRuleRow | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const engineRules = rules.filter((r) => r.status !== "archived").map((r) => toPricingRule(r as unknown as Record<string, unknown>));
  const vehicleName = (id: string | null) => (id ? (vehicles.find((v) => v.id === id)?.name ?? "Archived vehicle") : "All vehicles");
  const visible = rules.filter((r) => (showArchived ? r.status === "archived" : r.status !== "archived"));
  const archivedCount = rules.filter((r) => r.status === "archived").length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-1 rounded-lg bg-muted p-1 text-sm">
          <button className={cn("rounded-md px-3 py-1", !showArchived && "bg-background font-medium shadow-sm")} onClick={() => setShowArchived(false)}>
            Active rules
          </button>
          <button className={cn("rounded-md px-3 py-1", showArchived && "bg-background font-medium shadow-sm")} onClick={() => setShowArchived(true)}>
            Archived ({archivedCount})
          </button>
        </div>
        <Button onClick={() => setEditing("new")}>
          <Plus /> New rule
        </Button>
      </div>

      {visible.length === 0 ? (
        <EmptyState title={showArchived ? "No archived rules" : "No pricing rules yet"} description="Rules adjust the base rate on weekends, festivals, seasons or for long rentals." />
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {visible.map((r) => {
            const st = ruleState(r, now);
            return (
              <li key={r.id} className="flex flex-col rounded-xl border bg-card p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{r.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {RULE_TYPE_LABEL[r.rule_type as PricingRuleType] ?? r.rule_type} · {vehicleName(r.vehicle_id)}
                    </p>
                  </div>
                  <StatusBadge tone={st.tone}>{st.label}</StatusBadge>
                </div>
                <div className="mt-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <span className={cn("font-display text-xl font-semibold", Number(r.value) < 0 || r.rule_type === "duration_discount" ? "text-primary" : "text-foreground")}>
                    {describeAdjustment(r)}
                  </span>
                  <span className="text-xs text-muted-foreground">priority {r.priority}</span>
                </div>
                <p className="mt-1 text-sm text-muted-foreground">{whenText(r)}</p>
                {r.notes && <p className="mt-1 line-clamp-2 text-xs text-foreground/70">{r.notes}</p>}
                <div className="mt-auto flex items-center gap-2 border-t pt-3 mt-3">
                  {r.status !== "archived" && (
                    <label className="flex items-center gap-2 text-xs">
                      <Switch size="sm" checked={r.is_active} disabled={pending} onCheckedChange={(c) => run(() => setRuleActive(r.id, c))} />
                      Active
                    </label>
                  )}
                  <div className="ml-auto flex items-center gap-1">
                    <Button size="sm" variant="ghost" onClick={() => setPreviewing(r)}>
                      <Eye /> Preview
                    </Button>
                    {r.status === "draft" && (
                      <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => setRuleStatus(r.id, "published"))}>
                        <Rocket /> Publish
                      </Button>
                    )}
                    <DropdownMenu>
                      <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label="Rule actions" />}>
                        <MoreHorizontal />
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-44">
                        {r.status !== "archived" && (
                          <DropdownMenuItem onClick={() => setEditing(r)}>
                            <Pencil /> Edit
                          </DropdownMenuItem>
                        )}
                        {r.status === "published" && (
                          <DropdownMenuItem onClick={() => run(() => setRuleStatus(r.id, "draft"))}>
                            <Undo2 /> Move to drafts
                          </DropdownMenuItem>
                        )}
                        {r.status === "archived" ? (
                          <DropdownMenuItem onClick={() => run(() => setRuleStatus(r.id, "draft"))}>
                            <ArchiveRestore /> Restore as draft
                          </DropdownMenuItem>
                        ) : (
                          <>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem variant="destructive" onClick={() => setArchiving(r)}>
                              <Archive /> Archive
                            </DropdownMenuItem>
                          </>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {editing && (
        <RuleDialog
          rule={editing === "new" ? null : editing}
          vehicles={vehicles}
          allRules={engineRules}
          calendar={calendar}
          today={today}
          onClose={() => setEditing(null)}
        />
      )}
      {previewing && (
        <Dialog open onOpenChange={(o) => !o && setPreviewing(null)}>
          <DialogContent className="sm:max-w-xl">
            <DialogHeader>
              <DialogTitle>Preview · {previewing.name}</DialogTitle>
              <DialogDescription>Next 30 days with and without this rule{previewing.status !== "published" ? " (as if it were published)" : ""}.</DialogDescription>
            </DialogHeader>
            <RulePreview
              rule={toPricingRule(previewing as unknown as Record<string, unknown>)}
              allRules={engineRules}
              vehicles={vehicles}
              calendar={calendar}
              today={today}
            />
          </DialogContent>
        </Dialog>
      )}
      <ConfirmDialog
        open={!!archiving}
        onOpenChange={(o) => !o && setArchiving(null)}
        title={`Archive “${archiving?.name ?? ""}”?`}
        description="The rule stops affecting new quotations. Existing bookings keep their quoted prices. You can restore it later as a draft."
        confirmLabel="Archive rule"
        pending={pending}
        onConfirm={() => archiving && run(() => setRuleStatus(archiving.id, "archived"), { onSuccess: () => setArchiving(null) })}
      />
    </div>
  );
}

function toLocalInput(iso: string | null | undefined) {
  if (!iso) return "";
  const d = new Date(iso);
  if (d.getTime() <= Date.now()) return "";
  const t = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(d);
  return `${localDateKey(d)}T${t}`;
}

function RuleDialog({
  rule,
  vehicles,
  allRules,
  calendar,
  today,
  onClose,
}: {
  rule: PricingRuleRow | null;
  vehicles: PricingVehicleRow[];
  allRules: PricingRule[];
  calendar: CalendarEntry[];
  today: string;
  onClose: () => void;
}) {
  const { pending, run } = useRunner();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [showPreview, setShowPreview] = useState(false);
  const [f, setF] = useState({
    name: rule?.name ?? "",
    vehicle_id: rule?.vehicle_id ?? "all",
    rule_type: (rule?.rule_type ?? "festival") as PricingRuleType,
    adjustment: rule?.adjustment ?? "percent",
    value: rule ? String(rule.value) : "",
    days_of_week: rule?.days_of_week ?? [],
    start_date: rule?.start_date ?? "",
    end_date: rule?.end_date ?? "",
    min_days: rule?.min_days ? String(rule.min_days) : "",
    priority: String(rule?.priority ?? DEFAULT_PRIORITY.festival),
    status: (rule?.status === "draft" ? "draft" : rule ? "published" : "draft") as "draft" | "published",
    effective_from: toLocalInput(rule?.effective_from),
    is_active: rule?.is_active ?? true,
    notes: rule?.notes ?? "",
  });
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((p) => ({ ...p, [k]: v }));

  function changeType(t: string) {
    const type = t as PricingRuleType;
    setF((p) => ({
      ...p,
      rule_type: type,
      priority: rule ? p.priority : String(DEFAULT_PRIORITY[type]),
      days_of_week: p.days_of_week.length ? p.days_of_week : type === "weekend" ? [0, 5, 6] : type === "weekday" ? [1, 2, 3, 4] : [],
      adjustment: type === "duration_discount" && p.adjustment === "fixed_price" ? "percent" : p.adjustment,
    }));
  }

  const payload = {
    id: rule?.id,
    name: f.name,
    vehicle_id: f.vehicle_id === "all" ? null : f.vehicle_id,
    rule_type: f.rule_type,
    adjustment: f.adjustment,
    value: toNum(f.value) ?? Number.NaN,
    days_of_week: f.days_of_week,
    start_date: f.start_date || null,
    end_date: f.end_date || null,
    min_days: toNum(f.min_days),
    priority: toNum(f.priority) ?? 0,
    status: f.status,
    effective_from: f.effective_from || null,
    is_active: f.is_active,
    notes: f.notes,
  };

  const previewRule: PricingRule = {
    id: rule?.id ?? "__new__",
    vehicle_id: payload.vehicle_id,
    name: f.name || "This rule",
    rule_type: f.rule_type,
    status: f.status,
    adjustment: f.adjustment,
    value: toNum(f.value) ?? 0,
    days_of_week: f.days_of_week.length ? f.days_of_week : null,
    start_date: payload.start_date,
    end_date: payload.end_date,
    min_days: payload.min_days,
    priority: payload.priority,
    effective_from: new Date(0).toISOString(),
    is_active: true,
    created_at: rule?.created_at ?? new Date().toISOString(),
  };

  const isDuration = f.rule_type === "duration_discount";
  const valueLabel = f.adjustment === "fixed_price" ? "Price per day (₹)" : f.adjustment === "percent" ? "Percent (+ / −)" : "Amount (₹, + / −)";

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{rule ? "Edit pricing rule" : "New pricing rule"}</DialogTitle>
          <DialogDescription>Rules adjust a vehicle&apos;s base daily rate. Custom calendar prices still take precedence.</DialogDescription>
        </DialogHeader>
        <div className="grid max-h-[65vh] gap-4 overflow-y-auto px-0.5">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Rule name" htmlFor="r-name" error={errors.name} className="sm:col-span-2">
              <Input id="r-name" value={f.name} onChange={(e) => set("name", e.target.value)} placeholder="Christmas & New Year peak" />
            </Field>
            <Field label="Rule type">
              <SimpleSelect value={f.rule_type} onChange={changeType} options={Object.entries(RULE_TYPE_LABEL).map(([value, label]) => ({ value, label }))} />
            </Field>
            <Field label="Vehicle">
              <SimpleSelect
                value={f.vehicle_id}
                onChange={(v) => set("vehicle_id", v || "all")}
                options={[{ value: "all", label: "All vehicles" }, ...vehicles.map((v) => ({ value: v.id, label: v.name }))]}
              />
            </Field>
            <Field label="Adjustment" error={errors.adjustment}>
              <SimpleSelect
                value={f.adjustment}
                onChange={(v) => set("adjustment", v as typeof f.adjustment)}
                options={[
                  ...(isDuration ? [] : [{ value: "fixed_price", label: "Fixed daily price" }]),
                  { value: "percent", label: isDuration ? "Percent off rental" : "Percent of base rate" },
                  { value: "flat_add", label: isDuration ? "Flat amount off (₹)" : "Add / subtract amount (₹)" },
                ]}
              />
            </Field>
            <Field
              label={isDuration ? (f.adjustment === "percent" ? "Discount (%)" : "Discount (₹)") : valueLabel}
              htmlFor="r-value"
              error={errors.value}
              hint={!isDuration && f.adjustment === "percent" ? "Use a negative number for a discount, e.g. -20" : undefined}
            >
              <Input id="r-value" type="number" inputMode="decimal" value={f.value} onChange={(e) => set("value", e.target.value)} />
            </Field>
            {isDuration ? (
              <Field label="Minimum rental (days)" htmlFor="r-min" error={errors.min_days}>
                <Input id="r-min" type="number" min={2} value={f.min_days} onChange={(e) => set("min_days", e.target.value)} />
              </Field>
            ) : null}
            <Field label="Priority" htmlFor="r-priority" error={errors.priority} hint="Higher wins when several rules match a date">
              <Input id="r-priority" type="number" value={f.priority} onChange={(e) => set("priority", e.target.value)} />
            </Field>
          </div>

          {!isDuration && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field
                label={`Start date${NEEDS_RANGE.includes(f.rule_type) ? "" : " (optional)"}`}
                htmlFor="r-start"
                error={errors.start_date}
              >
                <Input id="r-start" type="date" value={f.start_date} onChange={(e) => set("start_date", e.target.value)} />
              </Field>
              <Field label={`End date${NEEDS_RANGE.includes(f.rule_type) ? "" : " (optional)"}`} htmlFor="r-end" error={errors.end_date}>
                <Input id="r-end" type="date" value={f.end_date} min={f.start_date || undefined} onChange={(e) => set("end_date", e.target.value)} />
              </Field>
              <Field
                label={`Days of the week${NEEDS_DAYS.includes(f.rule_type) ? "" : " (optional)"}`}
                error={errors.days_of_week}
                className="sm:col-span-2"
                hint={NEEDS_DAYS.includes(f.rule_type) ? undefined : "Leave empty to apply on every day in the range"}
              >
                <WeekdayPicker value={f.days_of_week} onChange={(v) => set("days_of_week", v)} />
              </Field>
            </div>
          )}

          <div className="grid gap-3 rounded-lg border bg-muted/30 p-3 sm:grid-cols-2">
            <Field label="Status">
              <SimpleSelect
                value={f.status}
                onChange={(v) => set("status", v as "draft" | "published")}
                options={[
                  { value: "draft", label: "Draft — not used in quotations" },
                  { value: "published", label: "Published" },
                ]}
              />
            </Field>
            <Field label="Go live from (IST, optional)" htmlFor="r-eff" hint="Leave empty to apply immediately when published">
              <Input id="r-eff" type="datetime-local" value={f.effective_from} onChange={(e) => set("effective_from", e.target.value)} />
            </Field>
            <label className="flex items-center gap-2 text-sm">
              <Switch checked={f.is_active} onCheckedChange={(c) => set("is_active", c)} /> Active
            </label>
          </div>

          <Field label="Internal notes" htmlFor="r-notes">
            <Textarea id="r-notes" rows={2} value={f.notes} onChange={(e) => set("notes", e.target.value)} />
          </Field>

          <div className="rounded-lg border">
            <button type="button" className="flex w-full items-center justify-between px-3 py-2 text-sm font-medium" onClick={() => setShowPreview((s) => !s)}>
              <span className="flex items-center gap-2">
                <Eye className="size-4" /> Preview the next 30 days
              </span>
              <span className="text-xs text-muted-foreground">{showPreview ? "Hide" : "Show"}</span>
            </button>
            {showPreview && (
              <div className="border-t p-3">
                {toNum(f.value) === null ? (
                  <p className="text-sm text-muted-foreground">Enter a value to see the effect.</p>
                ) : (
                  <RulePreview rule={previewRule} allRules={allRules} vehicles={vehicles} calendar={calendar} today={today} />
                )}
              </div>
            )}
          </div>
          <FutureOnlyNote />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <SubmitButton
            pending={pending}
            onClick={() =>
              run(
                async () => {
                  const res = await saveRule(payload);
                  setErrors(res.ok ? {} : (res.fieldErrors ?? {}));
                  return res;
                },
                { onSuccess: onClose, success: f.status === "published" ? "Rule published. New quotations use it." : "Draft saved." },
              )
            }
          >
            {f.status === "published" ? "Save & publish" : "Save draft"}
          </SubmitButton>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
