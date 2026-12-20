"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarClock, CheckSquare, ChevronLeft, ChevronRight, Layers, Pin, Sparkles, X } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { formatDateKey, formatINR } from "@/lib/format";
import { addDaysToKey, dayOfWeek } from "@/lib/time";
import { cn } from "@/lib/utils";
import type { CalendarEntry, PricingRule } from "@/features/pricing/types";
import type { ResolvedRate } from "@/features/pricing/engine";
import { SimpleSelect } from "@/features/admin/fleet/kit";
import { CATEGORY_CHIP, CATEGORY_LABEL, effectiveRate, toPricingVehicle } from "./mappers";
import type { PricingVehicleRow } from "./queries";
import { DayPriceDialog } from "./day-price-dialog";
import { BulkUpdateDialog } from "./bulk-update-dialog";

const WEEK_HEAD = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function monthMeta(month: string) {
  const [y, m] = month.split("-").map(Number);
  const first = `${month}-01`;
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const offset = (dayOfWeek(first) + 6) % 7; // Monday-first grid
  const prev = m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
  const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
  const label = new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(y, m - 1, 1)));
  return { first, days, offset, prev, next, label };
}

const SOURCE_LABEL = { calendar: "Custom price", rule: "Pricing rule", base: "Base rate" } as const;

export function PricingCalendar({
  vehicles,
  rules,
  calendar,
  month,
  selected,
  today,
}: {
  vehicles: PricingVehicleRow[];
  rules: PricingRule[];
  calendar: CalendarEntry[];
  month: string;
  selected: string; // vehicle id or "all"
  today: string;
}) {
  const router = useRouter();
  const meta = monthMeta(month);
  const pvs = useMemo(() => vehicles.map(toPricingVehicle), [vehicles]);
  const shown = selected === "all" ? pvs : pvs.filter((v) => v.id === selected);
  const [now] = useState(() => new Date());
  const [dialogDate, setDialogDate] = useState<string | null>(null);
  const [selecting, setSelecting] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [bulkOpen, setBulkOpen] = useState(false);

  const dates = Array.from({ length: meta.days }, (_, i) => addDaysToKey(meta.first, i));
  // Same engine the quotation uses: calendar price > highest-priority live rule > base rate.
  const rates = new Map<string, { vehicleId: string; name: string; r: ResolvedRate }[]>();
  for (const d of dates) rates.set(d, shown.map((v) => ({ vehicleId: v.id, name: v.name, r: effectiveRate(v, d, rules, calendar, now) })));

  const go = (params: { vehicle?: string; month?: string }) => {
    const sp = new URLSearchParams({ vehicle: params.vehicle ?? selected, month: params.month ?? month });
    router.push(`/admin/pricing?${sp.toString()}`);
  };

  function onCell(d: string) {
    if (d < today) return;
    if (selecting) setPicked((p) => (p.includes(d) ? p.filter((x) => x !== d) : [...p, d].sort()));
    else setDialogDate(d);
  }

  const dialogVehicleIds = selected === "all" ? pvs.map((v) => v.id) : [selected];
  const todayMonth = today.slice(0, 7);

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-col gap-3 rounded-xl border bg-card p-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <SimpleSelect
            className="w-56"
            value={selected}
            onChange={(v) => go({ vehicle: v || "all" })}
            options={[{ value: "all", label: "All vehicles (overview)" }, ...vehicles.map((v) => ({ value: v.id, label: v.name }))]}
          />
          <div className="flex items-center rounded-lg border">
            <Link href={`/admin/pricing?vehicle=${selected}&month=${meta.prev}`} className={buttonVariants({ variant: "ghost", size: "icon" })} aria-label="Previous month">
              <ChevronLeft />
            </Link>
            <span className="min-w-36 text-center font-display text-base font-semibold">{meta.label}</span>
            <Link href={`/admin/pricing?vehicle=${selected}&month=${meta.next}`} className={buttonVariants({ variant: "ghost", size: "icon" })} aria-label="Next month">
              <ChevronRight />
            </Link>
          </div>
          {month !== todayMonth && (
            <Link href={`/admin/pricing?vehicle=${selected}&month=${todayMonth}`} className={buttonVariants({ variant: "ghost", size: "sm" })}>
              This month
            </Link>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => setDialogDate(today)}>
            <CalendarClock /> Edit today&apos;s rate
          </Button>
          <Button variant="outline" size="sm" onClick={() => setDialogDate(addDaysToKey(today, 1))}>
            <CalendarClock /> Edit tomorrow&apos;s rate
          </Button>
          <Button
            variant={selecting ? "default" : "outline"}
            size="sm"
            onClick={() => {
              setSelecting((s) => !s);
              setPicked([]);
            }}
          >
            {selecting ? <X /> : <CheckSquare />} {selecting ? "Done selecting" : "Select dates"}
          </Button>
          <Button size="sm" onClick={() => setBulkOpen(true)}>
            <Layers /> Bulk update{picked.length ? ` (${picked.length})` : ""}
          </Button>
        </div>
      </div>

      {selecting && (
        <p className="rounded-lg bg-primary/5 px-3 py-2 text-sm text-primary">
          Tap dates to select them ({picked.length} selected), then choose <strong>Bulk update</strong>.
          {picked.length > 0 && (
            <button className="ml-2 underline" onClick={() => setPicked([])}>
              Clear selection
            </button>
          )}
        </p>
      )}

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <Pin className="size-3.5 text-primary" /> Custom calendar price
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Sparkles className="size-3.5 text-[#9a6a2f] dark:text-gold" /> Pricing rule
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-3 rounded-sm border bg-card" /> Base rate
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-3 rounded-sm bg-sand-deep/70 dark:bg-muted" /> Weekend
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-3 rounded-sm ring-2 ring-primary" /> Today
        </span>
      </div>

      {/* Desktop / tablet grid */}
      <div className="hidden sm:block">
        <div className="grid grid-cols-7 gap-1.5">
          {WEEK_HEAD.map((d) => (
            <div key={d} className="px-1 pb-1 text-xs font-medium text-muted-foreground">
              {d}
            </div>
          ))}
          {Array.from({ length: meta.offset }).map((_, i) => (
            <div key={`pad-${i}`} />
          ))}
          {dates.map((d) => (
            <DayCell
              key={d}
              date={d}
              items={rates.get(d) ?? []}
              overview={selected === "all"}
              isToday={d === today}
              isPast={d < today}
              picked={picked.includes(d)}
              selecting={selecting}
              onClick={() => onCell(d)}
            />
          ))}
        </div>
      </div>

      {/* Mobile agenda */}
      <ul className="divide-y rounded-xl border bg-card sm:hidden">
        {dates
          .filter((d) => d >= today || month !== todayMonth)
          .map((d) => {
            const items = rates.get(d) ?? [];
            const wk = [0, 6].includes(dayOfWeek(d));
            const special = items.filter((i) => i.r.source !== "base");
            const prices = items.map((i) => i.r.rate);
            const one = items[0];
            return (
              <li key={d}>
                <button
                  type="button"
                  disabled={d < today}
                  onClick={() => onCell(d)}
                  className={cn(
                    "flex w-full items-center gap-3 px-3 py-2.5 text-left disabled:opacity-50",
                    wk && "bg-sand-deep/40 dark:bg-muted/40",
                    picked.includes(d) && "bg-primary/10",
                  )}
                >
                  <span className={cn("w-16 shrink-0 text-sm", d === today && "font-semibold text-primary")}>{formatDateKey(d)}</span>
                  <span className="min-w-0 flex-1">
                    {selected === "all" ? (
                      <span className="text-xs text-muted-foreground">{special.length ? `${special.length} special price${special.length > 1 ? "s" : ""}` : "Standard"}</span>
                    ) : one ? (
                      <span className={cn("rounded px-1.5 py-0.5 text-[11px]", CATEGORY_CHIP[one.r.category] ?? CATEGORY_CHIP.custom)}>
                        {CATEGORY_LABEL[one.r.category] ?? one.r.category}
                      </span>
                    ) : null}
                    {one?.r.promotion && selected !== "all" && <span className="ml-1.5 text-[11px] text-coral">{one.r.promotion}</span>}
                  </span>
                  <span className="shrink-0 text-right font-semibold tabular">
                    {prices.length === 0 ? "—" : selected === "all" ? `${formatINR(Math.min(...prices))}–${formatINR(Math.max(...prices))}` : formatINR(prices[0])}
                  </span>
                  {one && selected !== "all" && one.r.source === "calendar" && <Pin className="size-3.5 shrink-0 text-primary" />}
                  {one && selected !== "all" && one.r.source === "rule" && <Sparkles className="size-3.5 shrink-0 text-[#9a6a2f] dark:text-gold" />}
                </button>
              </li>
            );
          })}
      </ul>

      {dialogDate && (
        <DayPriceDialog
          date={dialogDate}
          vehicles={pvs}
          initialVehicleIds={dialogVehicleIds}
          rules={rules}
          calendar={calendar}
          onClose={() => setDialogDate(null)}
        />
      )}
      {bulkOpen && (
        <BulkUpdateDialog
          vehicles={vehicles}
          initialVehicleIds={dialogVehicleIds}
          selectedDates={picked}
          defaultFrom={picked[0] ?? (month === todayMonth ? today : meta.first)}
          defaultTo={picked[picked.length - 1] ?? addDaysToKey(meta.first, meta.days - 1)}
          onClose={(published) => {
            setBulkOpen(false);
            if (published) {
              setSelecting(false);
              setPicked([]);
            }
          }}
        />
      )}
    </div>
  );
}

function DayCell({
  date,
  items,
  overview,
  isToday,
  isPast,
  picked,
  selecting,
  onClick,
}: {
  date: string;
  items: { vehicleId: string; name: string; r: ResolvedRate }[];
  overview: boolean;
  isToday: boolean;
  isPast: boolean;
  picked: boolean;
  selecting: boolean;
  onClick: () => void;
}) {
  const dow = dayOfWeek(date);
  const weekend = dow === 0 || dow === 6;
  const day = Number(date.slice(8));
  const one = items[0];
  const title = items.map((i) => `${i.name}: ${formatINR(i.r.rate)} · ${SOURCE_LABEL[i.r.source]}${i.r.rule_name ? ` (${i.r.rule_name})` : ""}`).join("\n");

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={isPast}
      title={title}
      aria-pressed={selecting ? picked : undefined}
      className={cn(
        "group relative flex min-h-24 flex-col rounded-lg border bg-card p-1.5 text-left transition-colors lg:min-h-28 lg:p-2",
        weekend && "bg-sand-deep/50 dark:bg-muted/50",
        !isPast && "hover:border-primary/50 hover:shadow-sm",
        isPast && "cursor-default opacity-45",
        isToday && "ring-2 ring-primary",
        picked && "border-primary bg-primary/10 dark:bg-primary/15",
      )}
    >
      <div className="flex items-center justify-between">
        <span className={cn("text-xs font-semibold tabular", isToday ? "text-primary" : "text-foreground/70")}>
          {day}
          {isToday && <span className="ml-1 font-normal">today</span>}
        </span>
        {selecting && !isPast && (
          <span className={cn("size-3.5 rounded border", picked ? "border-primary bg-primary" : "bg-background")} aria-hidden />
        )}
        {!selecting && !overview && one?.r.source === "calendar" && <Pin className="size-3.5 text-primary" aria-label="Custom price" />}
        {!selecting && !overview && one?.r.source === "rule" && <Sparkles className="size-3.5 text-[#9a6a2f] dark:text-gold" aria-label="Rule price" />}
      </div>

      {overview ? (
        <ul className="mt-1 space-y-px text-[11px] leading-tight">
          {items.slice(0, 6).map((i) => (
            <li key={i.vehicleId} className="flex items-center justify-between gap-1">
              <span className="truncate text-muted-foreground">{i.name.split(" ").slice(-2).join(" ")}</span>
              <span
                className={cn(
                  "shrink-0 tabular font-medium",
                  i.r.source === "calendar" && "text-primary",
                  i.r.source === "rule" && "text-[#9a6a2f] dark:text-gold",
                )}
              >
                {i.r.rate}
              </span>
            </li>
          ))}
          {items.length > 6 && <li className="text-muted-foreground">+{items.length - 6} more</li>}
        </ul>
      ) : one ? (
        <div className="mt-auto space-y-1">
          <p className="font-display text-base font-semibold leading-none tabular lg:text-lg">{formatINR(one.r.rate)}</p>
          <span className={cn("inline-block max-w-full truncate rounded px-1 py-px text-[10px] font-medium", CATEGORY_CHIP[one.r.category] ?? CATEGORY_CHIP.custom)}>
            {one.r.source === "calendar" && one.r.rule_name ? one.r.rule_name : (CATEGORY_LABEL[one.r.category] ?? one.r.category)}
          </span>
          {one.r.promotion && <p className="truncate text-[10px] text-coral">{one.r.promotion}</p>}
        </div>
      ) : null}
    </button>
  );
}
