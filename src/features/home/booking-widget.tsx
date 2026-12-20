"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useSyncExternalStore } from "react";
import { ArrowRight, CalendarClock, CornerDownLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { addDaysToKey, todayKey } from "@/lib/time";
import { cn } from "@/lib/utils";
import { FieldError, NativeInput, NativeSelect } from "@/features/fleet-public/fields";
import { TIME_OPTIONS, defaultWindow, timeLabel, windowIsOrdered, windowQuery, type SearchWindow, type VehicleTypeFilter } from "@/features/fleet-public/lib";

const noopSubscribe = () => () => {};

const TYPES: { value: VehicleTypeFilter; label: string }[] = [
  { value: "any", label: "Any" },
  { value: "scooter", label: "Scooter" },
  { value: "motorcycle", label: "Motorcycle" },
];

/**
 * Compact availability search shown inside the hero. Sized so the whole card
 * fits on the first screen on phones and desktops. Navigates to /scooters with
 * the chosen window; prices and availability are computed there on the server.
 */
export function BookingWidget({ today: serverToday, className }: { today: string; className?: string }) {
  const router = useRouter();
  const id = useId();
  // The page is cached (ISR), so prefer the visitor's current IST date once hydrated.
  const today = useSyncExternalStore(noopSubscribe, () => todayKey(), () => serverToday);
  const [picked, setPicked] = useState<SearchWindow | null>(null);
  const w = picked ?? defaultWindow(today);
  const [type, setType] = useState<VehicleTypeFilter>("any");
  const [error, setError] = useState<string | null>(null);

  const set = (patch: Partial<SearchWindow>) => {
    setError(null);
    const next = { ...w, ...patch };
    if (patch.pickupDate && next.returnDate <= patch.pickupDate) next.returnDate = addDaysToKey(patch.pickupDate, 1);
    setPicked(next);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (w.pickupDate < today) return setError("Pickup can't be in the past.");
    if (!windowIsOrdered(w)) return setError("Return must be after pickup.");
    router.push(`/scooters${windowQuery(w, { type: type === "any" ? undefined : type })}`);
  };

  return (
    <form
      onSubmit={submit}
      aria-label="Check scooter availability"
      className={cn(
        "relative rounded-[1.5rem] border border-white/40 bg-card/95 p-4 text-card-foreground shadow-[0_40px_90px_-30px_rgb(10_16_13/0.7)] backdrop-blur-xl sm:p-6 dark:border-white/10",
        className,
      )}
    >
      <div className="mb-3 flex items-center justify-between gap-3 sm:mb-5">
        <p className="font-display text-lg leading-none font-medium sm:text-2xl">Plan your ride</p>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-2.5 py-1 text-[11px] font-medium text-primary">
          <span className="size-1.5 rounded-full bg-primary" aria-hidden /> Live availability
        </span>
      </div>

      <div className="space-y-2.5 sm:space-y-3.5">
        <WindowRow
          icon={<CalendarClock className="size-3.5" aria-hidden />}
          label="Pickup"
          dateId={`${id}-pd`}
          timeId={`${id}-pt`}
          date={w.pickupDate}
          time={w.pickupTime}
          min={today}
          onDate={(v) => set({ pickupDate: v })}
          onTime={(v) => set({ pickupTime: v })}
        />
        <WindowRow
          icon={<CornerDownLeft className="size-3.5" aria-hidden />}
          label="Return"
          dateId={`${id}-rd`}
          timeId={`${id}-rt`}
          date={w.returnDate}
          time={w.returnTime}
          min={w.pickupDate}
          onDate={(v) => set({ returnDate: v })}
          onTime={(v) => set({ returnTime: v })}
        />

        <fieldset>
          <legend className="mb-1.5 text-xs font-medium text-muted-foreground">Vehicle</legend>
          <div className="grid grid-cols-3 gap-1 rounded-xl border bg-muted/50 p-1">
            {TYPES.map((t) => (
              <label
                key={t.value}
                className={cn(
                  "flex h-9 cursor-pointer items-center justify-center rounded-lg text-sm font-medium text-muted-foreground transition-colors has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/40",
                  type === t.value ? "bg-background text-foreground shadow-sm" : "hover:text-foreground",
                )}
              >
                <input
                  type="radio"
                  name={`${id}-type`}
                  value={t.value}
                  checked={type === t.value}
                  onChange={() => setType(t.value)}
                  className="sr-only"
                />
                {t.label}
              </label>
            ))}
          </div>
        </fieldset>
      </div>

      <FieldError message={error} />

      <Button type="submit" className="group mt-4 h-12 w-full rounded-full text-base sm:mt-5">
        Check availability <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
      </Button>
      <p className="mt-2.5 text-center text-[11px] text-muted-foreground sm:text-xs">No payment now · our team confirms every request</p>
    </form>
  );
}

function WindowRow(props: {
  icon: React.ReactNode;
  label: string;
  dateId: string;
  timeId: string;
  date: string;
  time: string;
  min: string;
  onDate: (v: string) => void;
  onTime: (v: string) => void;
}) {
  return (
    <div>
      <div className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
        {props.icon}
        {props.label}
      </div>
      <div className="grid grid-cols-[1.35fr_1fr] gap-2">
        <label htmlFor={props.dateId} className="sr-only">
          {props.label} date
        </label>
        <NativeInput id={props.dateId} type="date" required min={props.min} value={props.date} onChange={(e) => props.onDate(e.target.value)} />
        <label htmlFor={props.timeId} className="sr-only">
          {props.label} time
        </label>
        <NativeSelect id={props.timeId} value={props.time} onChange={(e) => props.onTime(e.target.value)}>
          {TIME_OPTIONS.map((t) => (
            <option key={t} value={t}>
              {timeLabel(t)}
            </option>
          ))}
        </NativeSelect>
      </div>
    </div>
  );
}
