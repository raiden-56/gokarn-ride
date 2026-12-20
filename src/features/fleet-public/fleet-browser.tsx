"use client";

import Link from "next/link";
import { useEffect, useId, useMemo, useRef, useState, useTransition } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { toast } from "sonner";
import { ArrowRight, CalendarSearch, GitCompareArrows, Loader2, SlidersHorizontal, X } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Sheet, SheetContent, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { EmptyState } from "@/components/shared/empty-state";
import { formatDateKey, formatINR } from "@/lib/format";
import { addDaysToKey } from "@/lib/time";
import { cn } from "@/lib/utils";
import type { VehicleListItem } from "@/features/site/queries";
import { getPeriodAvailability, type PeriodAvailability } from "./actions";
import { FieldError, NativeInput, NativeSelect } from "./fields";
import { TIME_OPTIONS, defaultWindow, timeLabel, windowIsOrdered, windowQuery, type SearchWindow, type VehicleTypeFilter } from "./lib";
import { VehicleCard } from "./vehicle-card";

type TransmissionFilter = "any" | "automatic" | "manual";

interface Filters {
  type: VehicleTypeFilter;
  transmission: TransmissionFilter;
  minPrice: number;
  maxPrice: number;
  onlyAvailable: boolean;
}

export function FleetBrowser({
  vehicles,
  today,
  initialWindow,
  initialType,
  initialAvailability,
  initialAvailabilityError,
}: {
  vehicles: VehicleListItem[];
  today: string;
  initialWindow: SearchWindow | null;
  initialType: VehicleTypeFilter;
  initialAvailability: PeriodAvailability | null;
  initialAvailabilityError?: string | null;
}) {
  const reduce = useReducedMotion();
  const prices = vehicles.map((v) => v.today_rate);
  const floor = prices.length ? Math.min(...prices) : 0;
  const ceil = prices.length ? Math.max(...prices) : 0;

  const [filters, setFilters] = useState<Filters>({ type: initialType, transmission: "any", minPrice: floor, maxPrice: ceil, onlyAvailable: false });
  const [window_, setWindow] = useState<SearchWindow | null>(initialWindow);
  const [draft, setDraft] = useState<SearchWindow>(initialWindow ?? defaultWindow(today));
  const [availability, setAvailability] = useState<PeriodAvailability | null>(initialAvailability);
  const [dateError, setDateError] = useState<string | null>(initialAvailabilityError ?? null);
  const [checking, startCheck] = useTransition();
  const [compare, setCompare] = useState<string[]>([]);
  const [sheetOpen, setSheetOpen] = useState(false);

  // Keep the URL shareable without a server round-trip.
  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    const q = windowQuery(window_, { type: filters.type === "any" ? undefined : filters.type });
    window.history.replaceState(null, "", `/scooters${q}`);
  }, [window_, filters.type]);

  const visible = useMemo(
    () =>
      vehicles.filter((v) => {
        if (filters.type !== "any" && v.vehicle_type !== filters.type) return false;
        if (filters.transmission !== "any" && v.transmission !== filters.transmission) return false;
        if (v.today_rate < filters.minPrice || v.today_rate > filters.maxPrice) return false;
        if (filters.onlyAvailable && availability && (availability[v.id]?.available ?? 0) < 1) return false;
        return true;
      }),
    [vehicles, filters, availability],
  );

  const activeCount =
    Number(filters.type !== "any") +
    Number(filters.transmission !== "any") +
    Number(filters.minPrice > floor || filters.maxPrice < ceil) +
    Number(Boolean(window_));

  const checkDates = (w: SearchWindow) => {
    if (w.pickupDate < today) return setDateError("Pickup can't be in the past.");
    if (!windowIsOrdered(w)) return setDateError("Return must be after pickup.");
    setDateError(null);
    startCheck(async () => {
      const res = await getPeriodAvailability(w);
      if (res.ok) {
        setAvailability(res.data);
        setWindow(w);
      } else {
        setDateError(res.error);
      }
    });
  };

  const clearDates = () => {
    setWindow(null);
    setAvailability(null);
    setDateError(null);
    setFilters((f) => ({ ...f, onlyAvailable: false }));
  };

  const resetAll = () => {
    setFilters({ type: "any", transmission: "any", minPrice: floor, maxPrice: ceil, onlyAvailable: false });
    clearDates();
  };

  const toggleCompare = (id: string, on: boolean) => {
    setCompare((prev) => {
      if (!on) return prev.filter((x) => x !== id);
      if (prev.includes(id)) return prev;
      if (prev.length >= 3) {
        toast.info("You can compare up to 3 vehicles at a time.");
        return prev;
      }
      return [...prev, id];
    });
  };

  const query = windowQuery(window_);

  const panel = (
    <FilterPanel
      filters={filters}
      setFilters={setFilters}
      floor={floor}
      ceil={ceil}
      draft={draft}
      setDraft={setDraft}
      today={today}
      checking={checking}
      dateError={dateError}
      hasWindow={Boolean(window_)}
      onCheck={() => checkDates(draft)}
      onClearDates={clearDates}
    />
  );

  return (
    <div className="grid gap-8 lg:grid-cols-[300px_1fr] lg:gap-10">
      {/* Desktop sidebar */}
      <aside className="hidden lg:block" aria-label="Filters">
        <div className="sticky top-28 rounded-[1.5rem] border bg-card p-5" data-lenis-prevent>
          {panel}
        </div>
      </aside>

      <div className="min-w-0">
        {/* Mobile toolbar */}
        <div className="mb-5 flex items-center justify-between gap-3 lg:hidden">
          <Button variant="outline" className="h-11 rounded-full px-4" onClick={() => setSheetOpen(true)}>
            <SlidersHorizontal className="size-4" /> Filters &amp; dates
            {activeCount > 0 && <span className="ml-1 rounded-full bg-primary px-1.5 text-xs text-primary-foreground tabular">{activeCount}</span>}
          </Button>
          <p className="text-sm text-muted-foreground" aria-live="polite">
            {visible.length} of {vehicles.length}
          </p>
        </div>
        <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
          <SheetContent side="bottom" className="max-h-[88dvh] rounded-t-[1.75rem]">
            <SheetHeader className="px-5 pt-5 pb-0">
              <SheetTitle className="font-display text-xl">Filters &amp; dates</SheetTitle>
            </SheetHeader>
            <div className="overflow-y-auto px-5 pb-2" data-lenis-prevent>
              {panel}
            </div>
            <SheetFooter className="flex-row border-t px-5 py-4">
              <Button variant="ghost" className="h-11 flex-1 rounded-full" onClick={resetAll}>
                Reset
              </Button>
              <Button className="h-11 flex-1 rounded-full" onClick={() => setSheetOpen(false)}>
                Show {visible.length} vehicle{visible.length === 1 ? "" : "s"}
              </Button>
            </SheetFooter>
          </SheetContent>
        </Sheet>

        {/* Summary row */}
        <div className="mb-6 hidden items-center justify-between gap-4 lg:flex">
          <p className="text-sm text-muted-foreground" aria-live="polite">
            Showing <span className="font-medium text-foreground">{visible.length}</span> of {vehicles.length} vehicles
            {window_ && (
              <>
                {" "}
                for <span className="font-medium text-foreground">{formatDateKey(window_.pickupDate)} {timeLabel(window_.pickupTime)}</span> →{" "}
                <span className="font-medium text-foreground">{formatDateKey(window_.returnDate)} {timeLabel(window_.returnTime)}</span>
              </>
            )}
          </p>
          {activeCount > 0 && (
            <Button variant="ghost" size="sm" className="rounded-full" onClick={resetAll}>
              <X className="size-3.5" /> Clear all
            </Button>
          )}
        </div>
        {window_ && (
          <p className="mb-5 rounded-2xl bg-primary/8 px-4 py-3 text-sm text-foreground/85 lg:hidden">
            Dates: {formatDateKey(window_.pickupDate)} {timeLabel(window_.pickupTime)} → {formatDateKey(window_.returnDate)} {timeLabel(window_.returnTime)}
          </p>
        )}

        {visible.length === 0 ? (
          <EmptyState
            icon={CalendarSearch}
            title="No vehicles match these filters"
            description={filters.onlyAvailable ? "Everything is booked for those dates. Try shifting your dates by a day or message us on WhatsApp." : "Try widening the price range or clearing a filter."}
            action={
              <Button variant="outline" className="rounded-full" onClick={resetAll}>
                Reset filters
              </Button>
            }
          />
        ) : (
          <ul className="grid gap-6 sm:grid-cols-2 2xl:grid-cols-3">
            <AnimatePresence initial={false}>
              {visible.map((v, i) => {
                const a = availability?.[v.id];
                const selected = compare.includes(v.id);
                return (
                  <motion.li
                    key={v.id}
                    layout={!reduce}
                    initial={reduce ? false : { opacity: 0, y: 16 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={reduce ? undefined : { opacity: 0, scale: 0.97 }}
                    transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
                  >
                    <VehicleCard
                      vehicle={v}
                      query={query}
                      priority={i < 2}
                      periodBadge={a ? <PeriodBadge available={a.available} /> : undefined}
                      footerSlot={
                        <label className="flex w-fit cursor-pointer items-center gap-2.5 text-sm text-muted-foreground select-none hover:text-foreground">
                          <Checkbox
                            checked={selected}
                            onCheckedChange={(c) => toggleCompare(v.id, Boolean(c))}
                            disabled={!selected && compare.length >= 3}
                            aria-label={`Compare ${v.name}`}
                          />
                          Add to compare
                        </label>
                      }
                    />
                  </motion.li>
                );
              })}
            </AnimatePresence>
          </ul>
        )}
      </div>

      {/* Compare tray */}
      <AnimatePresence>
        {compare.length > 0 && (
          <motion.div
            initial={reduce ? false : { y: 80, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={reduce ? undefined : { y: 80, opacity: 0 }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
            className="fixed inset-x-3 bottom-3 z-[45] mx-auto flex max-w-xl items-center gap-3 rounded-full border bg-ink py-2 pr-2 pl-5 text-sand shadow-2xl sm:bottom-6"
            role="region"
            aria-label="Compare selection"
          >
            <style>{`a[aria-label="Chat with us on WhatsApp"]{bottom:5.5rem}`}</style>
            <GitCompareArrows className="size-4 shrink-0 text-gold" />
            <p className="min-w-0 flex-1 truncate text-sm">
              <span className="font-semibold">{compare.length}</span> of 3 selected
              <span className="hidden text-sand/60 sm:inline"> · {vehicles.filter((v) => compare.includes(v.id)).map((v) => v.name).join(", ")}</span>
            </p>
            <button type="button" onClick={() => setCompare([])} className="rounded-full px-3 py-2 text-sm text-sand/70 hover:text-sand" aria-label="Clear comparison">
              Clear
            </button>
            {compare.length >= 2 ? (
              <Link href={`/compare?ids=${compare.join(",")}`} className={cn(buttonVariants(), "h-10 rounded-full bg-sand px-4 text-ink hover:bg-sand/90")}>
                Compare <ArrowRight className="size-4" />
              </Link>
            ) : (
              <span className="rounded-full bg-sand/10 px-4 py-2.5 text-xs text-sand/70">Pick one more</span>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function PeriodBadge({ available }: { available: number }) {
  return available > 0 ? (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-3 py-1 text-xs font-semibold text-white shadow-sm">
      <span className="size-1.5 rounded-full bg-white/80" aria-hidden />
      Available for your dates
    </span>
  ) : (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-coral px-3 py-1 text-xs font-semibold text-white shadow-sm">
      <span className="size-1.5 rounded-full bg-white/80" aria-hidden />
      Fully booked
    </span>
  );
}

function Segmented<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <fieldset>
      <legend className="mb-2 text-xs font-semibold text-muted-foreground">{label}</legend>
      <div className="grid gap-1 rounded-full border bg-muted/60 p-1" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            aria-pressed={value === o.value}
            onClick={() => onChange(o.value)}
            className={cn(
              "h-9 rounded-full px-2 text-sm font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/40",
              value === o.value ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {o.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

function FilterPanel({
  filters,
  setFilters,
  floor,
  ceil,
  draft,
  setDraft,
  today,
  checking,
  dateError,
  hasWindow,
  onCheck,
  onClearDates,
}: {
  filters: Filters;
  setFilters: React.Dispatch<React.SetStateAction<Filters>>;
  floor: number;
  ceil: number;
  draft: SearchWindow;
  setDraft: React.Dispatch<React.SetStateAction<SearchWindow>>;
  today: string;
  checking: boolean;
  dateError: string | null;
  hasWindow: boolean;
  onCheck: () => void;
  onClearDates: () => void;
}) {
  const id = useId();
  const setD = (patch: Partial<SearchWindow>) =>
    setDraft((prev) => {
      const next = { ...prev, ...patch };
      if (patch.pickupDate && next.returnDate <= patch.pickupDate) next.returnDate = addDaysToKey(patch.pickupDate, 1);
      return next;
    });

  return (
    <div className="space-y-7 py-2">
      <section aria-labelledby={`${id}-dates`} className="space-y-3">
        <h2 id={`${id}-dates`} className="font-display text-lg font-medium">
          Your dates
        </h2>
        <div className="grid grid-cols-[1.3fr_1fr] gap-2">
          <div>
            <label htmlFor={`${id}-pd`} className="mb-1 block text-xs font-medium text-muted-foreground">
              Pickup date
            </label>
            <NativeInput id={`${id}-pd`} type="date" min={today} value={draft.pickupDate} onChange={(e) => setD({ pickupDate: e.target.value })} />
          </div>
          <div>
            <label htmlFor={`${id}-pt`} className="mb-1 block text-xs font-medium text-muted-foreground">
              Time
            </label>
            <NativeSelect id={`${id}-pt`} value={draft.pickupTime} onChange={(e) => setD({ pickupTime: e.target.value })}>
              {TIME_OPTIONS.map((t) => (
                <option key={t} value={t}>
                  {timeLabel(t)}
                </option>
              ))}
            </NativeSelect>
          </div>
          <div>
            <label htmlFor={`${id}-rd`} className="mb-1 block text-xs font-medium text-muted-foreground">
              Return date
            </label>
            <NativeInput id={`${id}-rd`} type="date" min={draft.pickupDate} value={draft.returnDate} onChange={(e) => setD({ returnDate: e.target.value })} />
          </div>
          <div>
            <label htmlFor={`${id}-rt`} className="mb-1 block text-xs font-medium text-muted-foreground">
              Time
            </label>
            <NativeSelect id={`${id}-rt`} value={draft.returnTime} onChange={(e) => setD({ returnTime: e.target.value })}>
              {TIME_OPTIONS.map((t) => (
                <option key={t} value={t}>
                  {timeLabel(t)}
                </option>
              ))}
            </NativeSelect>
          </div>
        </div>
        <FieldError message={dateError} />
        <div className="flex gap-2">
          <Button type="button" className="h-10 flex-1 rounded-full" onClick={onCheck} disabled={checking}>
            {checking ? <Loader2 className="size-4 animate-spin" /> : <CalendarSearch className="size-4" />}
            Check availability
          </Button>
          {hasWindow && (
            <Button type="button" variant="ghost" className="h-10 rounded-full" onClick={onClearDates}>
              Clear
            </Button>
          )}
        </div>
        {hasWindow && (
          <label className="flex cursor-pointer items-center gap-2.5 text-sm">
            <Checkbox checked={filters.onlyAvailable} onCheckedChange={(c) => setFilters((f) => ({ ...f, onlyAvailable: Boolean(c) }))} />
            Only show available vehicles
          </label>
        )}
      </section>

      <Segmented
        label="Vehicle type"
        value={filters.type}
        onChange={(type) => setFilters((f) => ({ ...f, type }))}
        options={[
          { value: "any", label: "All" },
          { value: "scooter", label: "Scooter" },
          { value: "motorcycle", label: "Motorcycle" },
        ]}
      />
      <Segmented
        label="Transmission"
        value={filters.transmission}
        onChange={(transmission) => setFilters((f) => ({ ...f, transmission }))}
        options={[
          { value: "any", label: "Any" },
          { value: "automatic", label: "Automatic" },
          { value: "manual", label: "Manual" },
        ]}
      />

      {ceil > floor && (
        <fieldset>
          <legend className="mb-2 flex w-full items-baseline justify-between text-xs font-semibold text-muted-foreground">
            <span>Today&apos;s price per day</span>
            <span className="font-medium text-foreground tabular">
              {formatINR(filters.minPrice)} – {formatINR(filters.maxPrice)}
            </span>
          </legend>
          <div className="space-y-3">
            <label className="block">
              <span className="sr-only">Minimum price</span>
              <input
                type="range"
                min={floor}
                max={ceil}
                step={1}
                value={filters.minPrice}
                onChange={(e) => setFilters((f) => ({ ...f, minPrice: Math.min(Number(e.target.value), f.maxPrice) }))}
                className="w-full accent-[var(--primary)]"
                aria-valuetext={formatINR(filters.minPrice)}
              />
            </label>
            <label className="block">
              <span className="sr-only">Maximum price</span>
              <input
                type="range"
                min={floor}
                max={ceil}
                step={1}
                value={filters.maxPrice}
                onChange={(e) => setFilters((f) => ({ ...f, maxPrice: Math.max(Number(e.target.value), f.minPrice) }))}
                className="w-full accent-[var(--primary)]"
                aria-valuetext={formatINR(filters.maxPrice)}
              />
            </label>
          </div>
        </fieldset>
      )}
    </div>
  );
}
