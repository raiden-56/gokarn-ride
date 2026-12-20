import type { Metadata } from "next";
import Link from "next/link";
import { ArrowDownLeft, ArrowUpRight, Bike, ChevronLeft, ChevronRight, Wrench } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { PageHeader } from "@/components/admin/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formatDateKey, formatTime } from "@/lib/format";
import { BOOKING_STATUS, TONE_CLASSES } from "@/lib/status";
import { addDaysToKey, localDateKey, todayKey } from "@/lib/time";
import { cn } from "@/lib/utils";
import { computeRange, parseRange, rangeInstants, type CalendarRange, type CalendarView } from "@/features/admin/ops/calendar";
import { firstParam } from "@/features/admin/ops/queries";
import { nowMs } from "@/features/admin/ops/clock";
import type { BookingStatus } from "@/types/db";

export const metadata: Metadata = { title: "Calendar" };

const KIND_STYLE: Record<string, { bar: string; label: string }> = {
  hold: { bar: "bg-amber-200 text-amber-950 ring-amber-400 dark:bg-amber-900/70 dark:text-amber-50", label: "Hold (awaiting payment)" },
  reservation: { bar: "bg-sky-200 text-sky-950 ring-sky-400 dark:bg-sky-900/70 dark:text-sky-50", label: "Confirmed reservation" },
  rental: { bar: "bg-primary text-primary-foreground ring-primary", label: "On rent" },
  maintenance: { bar: "bg-red-200 text-red-950 ring-red-400 dark:bg-red-900/70 dark:text-red-50", label: "Maintenance" },
  blocked: { bar: "bg-neutral-300 text-neutral-900 ring-neutral-400 dark:bg-neutral-700 dark:text-neutral-50", label: "Blocked" },
  past: { bar: "bg-primary/25 text-foreground ring-primary/30", label: "Completed rental" },
};

interface LedgerRow {
  id: string;
  unit_id: string;
  booking_id: string | null;
  kind: string;
  period: string;
  active: boolean;
  release_reason: string | null;
  booking: { id: string; reference: string; status: BookingStatus; customer_snapshot: { full_name?: string } | null } | null;
  maintenance: { reason: string; service_type: string } | null;
}

interface CalBooking {
  id: string;
  reference: string;
  status: BookingStatus;
  pickup_at: string;
  return_at: string;
  customer_snapshot: { full_name?: string } | null;
  vehicle: { name: string } | null;
  unit: { registration_number: string } | null;
}

export default async function CalendarPage({ searchParams }: PageProps<"/admin/calendar">) {
  await requireRole("staff", "/admin/calendar");
  const supabase = await createClient();
  const sp = await searchParams;
  const viewParam = firstParam(sp.view);
  const view: CalendarView = viewParam === "month" || viewParam === "week" ? viewParam : "timeline";
  const dateParam = firstParam(sp.date);
  const anchor = dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam) ? dateParam : todayKey();
  const spanParam = Number(firstParam(sp.span));
  const span = [7, 14, 30].includes(spanParam) ? spanParam : 14;
  const range = computeRange(view, anchor, span);
  const { startAt, endAt } = rangeInstants(range);

  const href = (patch: Partial<{ view: CalendarView; date: string; span: number }>) => {
    const p = new URLSearchParams();
    const v = patch.view ?? view;
    if (v !== "timeline") p.set("view", v);
    p.set("date", patch.date ?? range.anchor);
    if (v === "timeline" && (patch.span ?? span) !== 14) p.set("span", String(patch.span ?? span));
    return `/admin/calendar?${p.toString()}`;
  };

  return (
    <div>
      <PageHeader title="Calendar" description="Holds, reservations, rentals and maintenance across the fleet." />
      <div className="mb-4 flex flex-col gap-3 rounded-xl border bg-card p-3 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-2">
          <Link href={href({ date: range.prev })} aria-label="Previous period" className={buttonVariants({ variant: "outline", size: "icon" })}>
            <ChevronLeft />
          </Link>
          <Link href={href({ date: view === "timeline" ? todayKey() : todayKey() })} className={buttonVariants({ variant: "outline" })}>
            Today
          </Link>
          <Link href={href({ date: range.next })} aria-label="Next period" className={buttonVariants({ variant: "outline", size: "icon" })}>
            <ChevronRight />
          </Link>
          <p className="ml-2 font-display text-lg font-semibold">{range.title}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border p-0.5">
            {(["timeline", "week", "month"] as CalendarView[]).map((v) => (
              <Link
                key={v}
                href={href({ view: v, date: anchor })}
                className={cn("rounded-md px-3 py-1 text-sm capitalize transition-colors", view === v ? "bg-primary text-primary-foreground" : "hover:bg-muted")}
              >
                {v === "timeline" ? "Fleet" : v}
              </Link>
            ))}
          </div>
          {view === "timeline" && (
            <div className="inline-flex rounded-lg border p-0.5">
              {[7, 14, 30].map((s) => (
                <Link key={s} href={href({ span: s })} className={cn("rounded-md px-2.5 py-1 text-sm tabular transition-colors", span === s ? "bg-muted font-medium" : "hover:bg-muted")}>
                  {s}d
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
      {view === "timeline" ? (
        <FleetTimeline supabase={supabase} range={range} startAt={startAt} endAt={endAt} />
      ) : (
        <BookingGrid supabase={supabase} range={range} startAt={startAt} endAt={endAt} />
      )}
    </div>
  );
}

type Supabase = Awaited<ReturnType<typeof createClient>>;

function DayHeader({ range, cell }: { range: CalendarRange; cell: number }) {
  const today = todayKey();
  return (
    <div className="flex">
      {Array.from({ length: range.days }).map((_, i) => {
        const k = addDaysToKey(range.start, i);
        const [, , d] = k.split("-");
        const weekend = ["Sat", "Sun"].includes(formatDateKey(k, { weekday: "short" }));
        return (
          <div key={k} style={{ width: cell }} className={cn("shrink-0 border-l px-1 py-1.5 text-center text-[11px] leading-tight", weekend && "bg-muted/50", k === today && "bg-primary/10 font-semibold text-primary")}>
            <span className="block text-muted-foreground">{formatDateKey(k, { weekday: "narrow" })}</span>
            <span className="tabular">{Number(d)}</span>
          </div>
        );
      })}
    </div>
  );
}

async function FleetTimeline({ supabase, range, startAt, endAt }: { supabase: Supabase; range: CalendarRange; startAt: Date; endAt: Date }) {
  const [unitsQ, ledgerQ] = await Promise.all([
    supabase.from("fleet_units").select("id, registration_number, nickname, status, vehicle:vehicles!fleet_units_vehicle_id_fkey(id,name,display_order)").is("archived_at", null).order("registration_number"),
    supabase
      .from("vehicle_availability")
      .select(
        "id, unit_id, booking_id, kind, period, active, release_reason, booking:bookings!vehicle_availability_booking_id_fkey(id,reference,status,customer_snapshot), maintenance:maintenance_blocks!vehicle_availability_maintenance_block_id_fkey(reason,service_type)",
      )
      .overlaps("period", `[${startAt.toISOString()},${endAt.toISOString()})`)
      .or("active.eq.true,release_reason.eq.returned")
      .limit(1000),
  ]);
  const units = ((unitsQ.data ?? []) as unknown as { id: string; registration_number: string; nickname: string; status: string; vehicle: { id: string; name: string; display_order: number } | null }[]).sort(
    (a, b) => (a.vehicle?.display_order ?? 0) - (b.vehicle?.display_order ?? 0) || (a.vehicle?.name ?? "").localeCompare(b.vehicle?.name ?? "") || a.registration_number.localeCompare(b.registration_number),
  );
  const ledger = (ledgerQ.data ?? []) as unknown as LedgerRow[];
  if (units.length === 0) {
    return (
      <EmptyState
        icon={Bike}
        title="No scooters in the fleet yet"
        description="Add vehicles and their registered units to see them on the timeline."
        action={
          <Link href="/admin/fleet" className={buttonVariants({ size: "sm" })}>
            Go to My Fleet
          </Link>
        }
      />
    );
  }
  const cell = range.days <= 7 ? 110 : range.days <= 14 ? 64 : 40;
  const total = endAt.getTime() - startAt.getTime();
  const pct = (d: Date) => Math.min(100, Math.max(0, ((d.getTime() - startAt.getTime()) / total) * 100));
  const now = nowMs();
  const nowPct = now > startAt.getTime() && now < endAt.getTime() ? pct(new Date(now)) : null;
  const LABEL_W = 168;

  return (
    <div className="space-y-3">
      <div className="overflow-x-auto rounded-xl border bg-card" data-lenis-prevent>
        <div style={{ minWidth: LABEL_W + range.days * cell }}>
          <div className="sticky top-0 z-10 flex border-b bg-card">
            <div style={{ width: LABEL_W }} className="sticky left-0 z-20 shrink-0 bg-card px-3 py-2 text-xs font-medium text-muted-foreground">
              Unit
            </div>
            <DayHeader range={range} cell={cell} />
          </div>
          {units.map((u, idx) => {
            const showGroup = idx === 0 || u.vehicle?.name !== units[idx - 1].vehicle?.name;
            const entries = ledger.filter((l) => l.unit_id === u.id);
            return (
              <div key={u.id}>
                {showGroup && (
                  <div className="sticky left-0 border-b bg-muted/40 px-3 py-1 text-xs font-semibold" style={{ width: LABEL_W + range.days * cell }}>
                    {u.vehicle?.name}
                  </div>
                )}
                <div className="flex border-b last:border-b-0">
                  <div style={{ width: LABEL_W }} className="sticky left-0 z-10 shrink-0 border-r bg-card px-3 py-2">
                    <p className="font-mono text-xs font-semibold">{u.registration_number}</p>
                    <p className="truncate text-[11px] text-muted-foreground">{u.nickname || u.status}</p>
                  </div>
                  <div className="relative h-12 flex-1">
                    <div className="absolute inset-0 flex">
                      {Array.from({ length: range.days }).map((_, i) => {
                        const k = addDaysToKey(range.start, i);
                        const weekend = ["Sat", "Sun"].includes(formatDateKey(k, { weekday: "short" }));
                        return <div key={i} style={{ width: cell }} className={cn("shrink-0 border-l", weekend && "bg-muted/30")} />;
                      })}
                    </div>
                    {nowPct !== null && <div className="absolute inset-y-0 z-[5] w-px bg-coral" style={{ left: `${nowPct}%` }} aria-hidden />}
                    {entries.map((e) => {
                      const r = parseRange(e.period);
                      if (!r) return null;
                      const style = KIND_STYLE[!e.active ? "past" : e.kind] ?? KIND_STYLE.blocked;
                      const left = pct(r.start);
                      const width = Math.max(pct(r.end) - left, 0.8);
                      const label = e.booking ? `${e.booking.reference} · ${e.booking.customer_snapshot?.full_name ?? ""}` : e.maintenance ? e.maintenance.reason || e.maintenance.service_type || "Maintenance" : style.label;
                      const title = `${style.label}: ${label} (${formatTime(r.start)} ${formatDateKey(localDateKey(r.start))} → ${formatTime(r.end)} ${formatDateKey(localDateKey(r.end))})`;
                      const cls = cn("absolute top-2 bottom-2 z-[6] flex items-center gap-1 overflow-hidden rounded-md px-1.5 text-[11px] font-medium whitespace-nowrap ring-1 ring-inset", style.bar);
                      const content = (
                        <>
                          {e.kind === "maintenance" && <Wrench className="size-3 shrink-0" />}
                          <span className="truncate">{label}</span>
                        </>
                      );
                      return e.booking ? (
                        <Link key={e.id} href={`/admin/bookings/${e.booking.id}`} title={title} className={cn(cls, "hover:brightness-95")} style={{ left: `${left}%`, width: `${width}%` }}>
                          {content}
                        </Link>
                      ) : (
                        <div key={e.id} title={title} className={cls} style={{ left: `${left}%`, width: `${width}%` }}>
                          {content}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
      <Legend />
    </div>
  );
}

function Legend() {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted-foreground">
      {(["hold", "reservation", "rental", "maintenance", "past"] as const).map((k) => (
        <span key={k} className="inline-flex items-center gap-1.5">
          <span className={cn("size-3 rounded-sm ring-1 ring-inset", KIND_STYLE[k].bar)} aria-hidden /> {KIND_STYLE[k].label}
        </span>
      ))}
      <span className="inline-flex items-center gap-1.5">
        <span className="h-3 w-px bg-coral" aria-hidden /> Now
      </span>
      <span>Bars include the turnaround buffer after each return.</span>
    </div>
  );
}

async function BookingGrid({ supabase, range, startAt, endAt }: { supabase: Supabase; range: CalendarRange; startAt: Date; endAt: Date }) {
  const { data } = await supabase
    .from("bookings")
    .select("id, reference, status, pickup_at, return_at, customer_snapshot, vehicle:vehicles!bookings_vehicle_id_fkey(name), unit:fleet_units!bookings_unit_id_fkey(registration_number)")
    .lt("pickup_at", endAt.toISOString())
    .gt("return_at", startAt.toISOString())
    .not("status", "in", "(cancelled,rejected,expired,no_show)")
    .order("pickup_at")
    .limit(800);
  const bookings = (data ?? []) as unknown as CalBooking[];
  const today = todayKey();
  const isWeek = range.view === "week";
  const monthPrefix = range.anchor.slice(0, 7);

  const eventsFor = (k: string) => {
    const out: { b: CalBooking; type: "pickup" | "return" | "ongoing" }[] = [];
    for (const b of bookings) {
      const p = localDateKey(new Date(b.pickup_at));
      const r = localDateKey(new Date(b.return_at));
      if (p === k) out.push({ b, type: "pickup" });
      else if (r === k) out.push({ b, type: "return" });
      else if (p < k && r > k) out.push({ b, type: "ongoing" });
    }
    const order = { pickup: 0, return: 1, ongoing: 2 };
    return out.sort((x, y) => order[x.type] - order[y.type] || (x.type === "return" ? x.b.return_at.localeCompare(y.b.return_at) : x.b.pickup_at.localeCompare(y.b.pickup_at)));
  };

  return (
    <div className="space-y-3">
      <div className="overflow-x-auto rounded-xl border bg-card" data-lenis-prevent>
        <div className={cn("grid grid-cols-7", isWeek ? "min-w-[900px]" : "min-w-[760px]")}>
          {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
            <div key={d} className="border-b px-2 py-1.5 text-xs font-medium text-muted-foreground">
              {d}
            </div>
          ))}
          {Array.from({ length: range.days }).map((_, i) => {
            const k = addDaysToKey(range.start, i);
            const ev = eventsFor(k);
            const limit = isWeek ? 30 : 4;
            const outside = !isWeek && !k.startsWith(monthPrefix);
            const ongoing = ev.filter((e) => e.type === "ongoing").length;
            const visible = isWeek ? ev : ev.filter((e) => e.type !== "ongoing");
            return (
              <div key={k} className={cn("min-h-28 border-b border-l p-1.5 [&:nth-child(7n+1)]:border-l-0", isWeek && "min-h-80", outside && "bg-muted/30 text-muted-foreground", k === today && "bg-primary/[0.05]")}>
                <div className="mb-1 flex items-center justify-between">
                  <span className={cn("inline-flex size-6 items-center justify-center rounded-full text-xs tabular", k === today && "bg-primary font-semibold text-primary-foreground")}>{Number(k.slice(8))}</span>
                  {!isWeek && ongoing > 0 && <span className="text-[10px] text-muted-foreground">{ongoing} on rent</span>}
                </div>
                <ul className="space-y-1">
                  {visible.slice(0, limit).map(({ b, type }) => (
                    <li key={`${b.id}-${type}`}>
                      <Link
                        href={`/admin/bookings/${b.id}`}
                        title={`${b.reference} · ${BOOKING_STATUS[b.status].label}`}
                        className={cn("flex items-center gap-1 rounded px-1 py-0.5 text-[11px] leading-tight ring-1 ring-inset hover:brightness-95", TONE_CLASSES[BOOKING_STATUS[b.status].tone], type === "ongoing" && "opacity-60")}
                      >
                        {type === "pickup" ? <ArrowUpRight className="size-3 shrink-0" /> : type === "return" ? <ArrowDownLeft className="size-3 shrink-0" /> : <Bike className="size-3 shrink-0" />}
                        <span className="tabular">{type === "pickup" ? formatTime(b.pickup_at) : type === "return" ? formatTime(b.return_at) : ""}</span>
                        <span className="truncate">
                          {b.customer_snapshot?.full_name?.split(" ")[0] ?? b.reference}
                          {isWeek ? ` · ${b.vehicle?.name ?? ""}${b.unit ? ` (${b.unit.registration_number})` : ""}` : ""}
                        </span>
                      </Link>
                    </li>
                  ))}
                  {visible.length > limit && (
                    <li>
                      <Link href={`/admin/calendar?view=week&date=${k}`} className="px-1 text-[11px] font-medium text-primary hover:underline">
                        +{visible.length - limit} more
                      </Link>
                    </li>
                  )}
                </ul>
              </div>
            );
          })}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1">
          <ArrowUpRight className="size-3" /> Pickup
        </span>
        <span className="inline-flex items-center gap-1">
          <ArrowDownLeft className="size-3" /> Return
        </span>
        <span className="inline-flex items-center gap-1">
          <Bike className="size-3" /> On rent
        </span>
        <span>Colours follow booking status. {bookings.length === 0 ? "No bookings in this period." : `${bookings.length} booking${bookings.length === 1 ? "" : "s"} in this period.`}</span>
      </div>
    </div>
  );
}
