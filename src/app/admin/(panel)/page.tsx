import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Bike,
  CalendarCheck,
  CalendarPlus,
  CalendarRange,
  CircleDollarSign,
  ClipboardCheck,
  Hourglass,
  Inbox,
  IndianRupee,
  KeyRound,
  MessageSquare,
  ShieldCheck,
  Tags,
  Truck,
  Undo2,
  Wallet,
  Wrench,
} from "lucide-react";
import { PageHeader, Panel, StatCard } from "@/components/admin/page-header";
import { BookingStatusBadge, DeliveryStatusBadge } from "@/components/shared/booking-status-badge";
import { hasMinRole, hasPermission, requireRole, type SessionUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formatDateKey, formatDateShort, formatDateTime, formatINR, formatRelative, formatTime } from "@/lib/format";
import { LIVE_BOOKING_STATUSES, PENDING_REQUEST_STATUSES } from "@/lib/status";
import { addDaysToKey, localDateKey, todayKey, zonedDateTime } from "@/lib/time";
import { cn } from "@/lib/utils";
import { BOOKING_LIST_SELECT, dayBounds, firstParam } from "@/features/admin/ops/queries";
import { DailyBars, TopVehicles, type DayPoint } from "@/features/admin/ops/components/overview-charts";
import { PanelSkeleton, StatGridSkeleton } from "@/features/admin/ops/components/skeletons";
import type { BookingListRow } from "@/features/admin/ops/types";
import type { DeliveryStatus, Enquiry } from "@/types/db";

export const metadata: Metadata = { title: "Overview" };

export default async function OverviewPage({ searchParams }: PageProps<"/admin">) {
  const user = await requireRole("staff", "/admin");
  const sp = await searchParams;
  const isAdmin = hasMinRole(user, "admin");
  const today = todayKey();
  const hour = Number(new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", hourCycle: "h23" }).format(new Date()));
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const name = (user.profile.full_name || "").split(" ")[0];

  return (
    <div className="space-y-6">
      <PageHeader title={`${greeting}${name ? `, ${name}` : ""}`} description={formatDateKey(today, { weekday: "long", day: "numeric", month: "long", year: "numeric" })} />
      {firstParam(sp.denied) === "1" && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-300/60 bg-amber-50/60 px-4 py-3 text-sm dark:bg-amber-950/20">
          <AlertTriangle className="size-4 text-amber-700 dark:text-amber-300" /> You don&apos;t have access to that page. Ask an admin if you need it.
        </div>
      )}
      <QuickActions user={user} />
      <Suspense
        fallback={
          <div className="space-y-6">
            <StatGridSkeleton count={isAdmin ? 12 : 8} />
            <div className="grid gap-6 lg:grid-cols-2">
              <PanelSkeleton rows={4} />
              <PanelSkeleton rows={4} />
            </div>
          </div>
        }
      >
        <OverviewData user={user} />
      </Suspense>
    </div>
  );
}

function QuickActions({ user }: { user: SessionUser }) {
  const isAdmin = hasMinRole(user, "admin");
  const actions = [
    { href: "/admin/bookings/new", label: "Create manual booking", icon: CalendarPlus, show: isAdmin },
    { href: "/admin/requests", label: "Approve booking", icon: Inbox, show: isAdmin },
    { href: "/admin/payments", label: "Record payment", icon: IndianRupee, show: hasPermission(user, "payments.record") },
    { href: "/admin/deliveries", label: "Schedule delivery", icon: Truck, show: true },
    { href: "/admin/bookings?status=active", label: "Complete return inspection", icon: ClipboardCheck, show: true },
    { href: "/admin/calendar", label: "View calendar", icon: CalendarRange, show: true },
    { href: "/admin/pricing", label: "Change today's pricing", icon: Tags, show: isAdmin },
    { href: "/admin/fleet/new", label: "Add a vehicle", icon: Bike, show: isAdmin },
    { href: "/admin/fleet", label: "Add maintenance block", icon: Wrench, show: isAdmin },
  ].filter((a) => a.show);
  return (
    <nav aria-label="Quick actions" className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 lg:mx-0 lg:flex-wrap lg:px-0">
      {actions.map((a) => (
        <Link key={a.href + a.label} href={a.href} className="inline-flex shrink-0 items-center gap-2 rounded-full border bg-card px-3.5 py-2 text-sm font-medium transition-colors hover:border-primary/40 hover:bg-primary/5">
          <a.icon className="size-4 text-primary" /> {a.label}
        </Link>
      ))}
    </nav>
  );
}

async function OverviewData({ user }: { user: SessionUser }) {
  const supabase = await createClient();
  const isAdmin = hasMinRole(user, "admin");
  const now = new Date();
  const nowIso = now.toISOString();
  const today = todayKey();
  const tb = dayBounds(today);
  const monthStartKey = `${today.slice(0, 7)}-01`;
  const monthStart = zonedDateTime(monthStartKey, "00:00").toISOString();
  const start30Key = addDaysToKey(today, -29);
  const start30 = dayBounds(start30Key).start;
  const revenueFrom = monthStart < start30 ? monthStart : start30;
  const start90 = dayBounds(addDaysToKey(today, -89)).start;
  const in7 = dayBounds(addDaysToKey(today, 7)).end;
  const OPEN_TASK: DeliveryStatus[] = ["not_assigned", "assigned", "out_for_delivery", "collection_scheduled"];

  const count = { count: "exact" as const, head: true };
  const [
    todayReq,
    awaitingApproval,
    awaitingPayment,
    confirmed,
    activeRentals,
    pickupsToday,
    returnsDue,
    fleet,
    tasksToday,
    openTasks,
    depositsPending,
    upcomingPickups,
    enquiries,
    pendingPayments,
  ] = await Promise.all([
    supabase.from("bookings").select("id", count).gte("created_at", tb.start).lt("created_at", tb.end),
    supabase.from("bookings").select("id", count).in("status", PENDING_REQUEST_STATUSES),
    supabase.from("bookings").select("hold_expires_at", { count: "exact" }).eq("status", "awaiting_payment").order("hold_expires_at", { ascending: true }).limit(1),
    supabase.from("bookings").select("id", count).eq("status", "confirmed").gte("return_at", nowIso),
    supabase.from("bookings").select("id", count).in("status", ["handed_over", "active"]),
    supabase.from("bookings").select(BOOKING_LIST_SELECT).in("status", LIVE_BOOKING_STATUSES).gte("pickup_at", tb.start).lt("pickup_at", tb.end).order("pickup_at"),
    supabase.from("bookings").select(BOOKING_LIST_SELECT).in("status", ["handed_over", "active"]).order("return_at").limit(50),
    supabase.from("fleet_unit_live_status").select("live_status"),
    supabase.from("delivery_tasks").select("id, status", { count: "exact" }).gte("scheduled_at", tb.start).lt("scheduled_at", tb.end),
    supabase
      .from("delivery_tasks")
      .select("id, booking_id, kind, scheduled_at, slot, hotel_name, address, status, booking:bookings!delivery_tasks_booking_id_fkey(reference, customer_snapshot)")
      .in("status", OPEN_TASK)
      .lt("scheduled_at", in7)
      .order("scheduled_at")
      .limit(6),
    supabase.from("security_deposits").select("amount_collected, deduction_amount").eq("status", "refund_pending"),
    supabase.from("bookings").select(BOOKING_LIST_SELECT).in("status", ["awaiting_payment", "confirmed"]).gte("pickup_at", tb.end).lt("pickup_at", in7).order("pickup_at").limit(6),
    supabase.from("enquiries").select("id, name, subject, message, type, status, created_at").order("created_at", { ascending: false }).limit(5),
    supabase.from("payments").select("id", count).eq("verification_status", "pending"),
  ]);

  const [revenue, trend, outstandingQ, topQ] = isAdmin
    ? await Promise.all([
        supabase.from("payments").select("amount, paid_at").eq("verification_status", "verified").gte("paid_at", revenueFrom).limit(5000),
        supabase.from("bookings").select("created_at").gte("created_at", start30).limit(5000),
        supabase.from("bookings").select("total_amount, amount_paid").in("status", ["confirmed", "handed_over", "active", "returned"]),
        supabase.from("bookings").select("vehicle:vehicles!bookings_vehicle_id_fkey(name)").in("status", ["confirmed", "handed_over", "active", "returned", "completed"]).gte("pickup_at", start90).limit(5000),
      ])
    : [null, null, null, null];

  const live = (fleet.data ?? []) as { live_status: string }[];
  const available = live.filter((u) => u.live_status === "available").length;
  const maintenance = live.filter((u) => u.live_status === "maintenance").length;
  const returnsAll = (returnsDue.data ?? []) as unknown as BookingListRow[];
  const returnsToday = returnsAll.filter((b) => b.return_at < tb.end);
  const overdue = returnsAll.filter((b) => b.return_at < nowIso);
  const pickups = (pickupsToday.data ?? []) as unknown as BookingListRow[];
  const pickupsPending = pickups.filter((b) => b.status === "confirmed" || b.status === "awaiting_payment");
  const tasks = (tasksToday.data ?? []) as { id: string; status: DeliveryStatus }[];
  const depRows = (depositsPending.data ?? []) as { amount_collected: number; deduction_amount: number }[];
  const depositDue = depRows.reduce((n, d) => n + Math.max(0, Number(d.amount_collected) - Number(d.deduction_amount)), 0);
  const soonestHold = (awaitingPayment.data?.[0] as { hold_expires_at: string | null } | undefined)?.hold_expires_at ?? null;

  // ---------- admin money metrics (IST day buckets)
  const revRows = (revenue?.data ?? []) as { amount: number; paid_at: string }[];
  const collectionsToday = revRows.filter((p) => p.paid_at >= tb.start && p.paid_at < tb.end).reduce((n, p) => n + Number(p.amount), 0);
  const monthRevenue = revRows.filter((p) => p.paid_at >= monthStart).reduce((n, p) => n + Number(p.amount), 0);
  const outstanding = ((outstandingQ?.data ?? []) as { total_amount: number; amount_paid: number }[]).reduce((n, b) => n + Math.max(0, Number(b.total_amount) - Number(b.amount_paid)), 0);
  const days = Array.from({ length: 30 }, (_, i) => addDaysToKey(start30Key, i));
  const bucket = (rows: { at: string; v: number }[]): DayPoint[] => {
    const m = new Map<string, number>();
    for (const r of rows) {
      const k = localDateKey(new Date(r.at));
      m.set(k, (m.get(k) ?? 0) + r.v);
    }
    return days.map((k) => ({ key: k, label: formatDateKey(k, { day: "numeric", month: "short" }), value: Math.round(m.get(k) ?? 0) }));
  };
  const bookingTrend = bucket(((trend?.data ?? []) as { created_at: string }[]).map((b) => ({ at: b.created_at, v: 1 })));
  const revenueTrend = bucket(revRows.filter((p) => p.paid_at >= start30).map((p) => ({ at: p.paid_at, v: Number(p.amount) })));
  const topMap = new Map<string, number>();
  for (const r of (topQ?.data ?? []) as unknown as { vehicle: { name: string } | null }[]) {
    const n = r.vehicle?.name ?? "Unknown";
    topMap.set(n, (topMap.get(n) ?? 0) + 1);
  }
  const top = [...topMap.entries()].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value).slice(0, 6);

  const upcoming = (upcomingPickups.data ?? []) as unknown as BookingListRow[];
  const taskList = (openTasks.data ?? []) as unknown as {
    id: string;
    booking_id: string;
    kind: "delivery" | "collection";
    scheduled_at: string;
    slot: string | null;
    hotel_name: string;
    address: string;
    status: DeliveryStatus;
    booking: { reference: string; customer_snapshot: { full_name?: string } | null } | null;
  }[];
  const enquiryRows = (enquiries.data ?? []) as Pick<Enquiry, "id" | "name" | "subject" | "message" | "type" | "status" | "created_at">[];

  return (
    <div className="space-y-6">
      {(overdue.length > 0 || (pendingPayments.count ?? 0) > 0) && (
        <div className="grid gap-3 md:grid-cols-2">
          {overdue.length > 0 && (
            <Link href="/admin/bookings?status=active" className="flex items-center justify-between gap-3 rounded-xl border border-red-300/60 bg-red-50/60 px-4 py-3 text-sm hover:bg-red-50 dark:bg-red-950/20">
              <span className="flex items-center gap-2">
                <AlertTriangle className="size-4 text-destructive" /> {overdue.length} rental{overdue.length === 1 ? " is" : "s are"} overdue for return
              </span>
              <ArrowRight className="size-4" />
            </Link>
          )}
          {(pendingPayments.count ?? 0) > 0 && (
            <Link href="/admin/payments" className="flex items-center justify-between gap-3 rounded-xl border border-amber-300/60 bg-amber-50/60 px-4 py-3 text-sm hover:bg-amber-50 dark:bg-amber-950/20">
              <span className="flex items-center gap-2">
                <ShieldCheck className="size-4 text-amber-700 dark:text-amber-300" /> {pendingPayments.count} payment{pendingPayments.count === 1 ? "" : "s"} waiting for verification
              </span>
              <ArrowRight className="size-4" />
            </Link>
          )}
        </div>
      )}

      <section aria-label="Today" className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
        {isAdmin && <StatCard label="Requests today" value={todayReq.count ?? 0} icon={<Inbox />} href="/admin/requests" />}
        {isAdmin && <StatCard label="Awaiting approval" value={awaitingApproval.count ?? 0} icon={<ClipboardCheck />} tone={(awaitingApproval.count ?? 0) > 0 ? "warning" : "default"} href="/admin/requests" />}
        <StatCard
          label="Approved, awaiting payment"
          value={awaitingPayment.count ?? 0}
          icon={<Hourglass />}
          hint={soonestHold ? `Next hold lapses ${formatRelative(soonestHold)}` : "No active holds"}
          href="/admin/bookings?status=awaiting_payment"
        />
        <StatCard label="Confirmed upcoming" value={confirmed.count ?? 0} icon={<CalendarCheck />} href="/admin/bookings?status=confirmed" />
        <StatCard label="Active rentals" value={activeRentals.count ?? 0} icon={<KeyRound />} tone="brand" href="/admin/bookings?status=active" />
        <StatCard label="Pickups today" value={pickups.length} icon={<Bike />} hint={pickupsPending.length ? `${pickupsPending.length} still to hand over` : pickups.length ? "All handed over" : undefined} />
        <StatCard
          label="Returns today"
          value={returnsToday.length}
          icon={<Undo2 />}
          hint={overdue.length ? `${overdue.length} overdue` : undefined}
          tone={overdue.length ? "danger" : "default"}
          href="/admin/bookings?status=active"
        />
        <StatCard label="Scooters available now" value={`${available}/${live.length}`} icon={<Bike />} hint={maintenance ? `${maintenance} under maintenance` : "None in maintenance"} href="/admin/fleet" />
        <StatCard label="Delivery tasks today" value={tasksToday.count ?? 0} icon={<Truck />} hint={`${tasks.filter((t) => OPEN_TASK.includes(t.status)).length} open`} href="/admin/deliveries" />
        <StatCard label="Deposits to refund" value={formatINR(depositDue)} icon={<ShieldCheck />} hint={`${depRows.length} pending`} tone={depRows.length ? "warning" : "default"} href="/admin/deposits?tab=refund_pending" />
        {isAdmin && <StatCard label="Collected today" value={formatINR(collectionsToday)} icon={<Wallet />} hint="Verified payments" />}
        {isAdmin && <StatCard label="Rental revenue this month" value={formatINR(monthRevenue)} icon={<CircleDollarSign />} hint="Verified, excl. deposits" tone="brand" />}
        {isAdmin && <StatCard label="Outstanding balances" value={formatINR(outstanding)} icon={<IndianRupee />} hint="Confirmed → returned" href="/admin/bookings?status=confirmed,handed_over,active,returned" />}
      </section>

      {isAdmin && (
        <div className="grid gap-6 xl:grid-cols-3">
          <Panel title="Booking requests · last 30 days">
            <DailyBars data={bookingTrend} unit="requests" empty="No booking requests in the last 30 days." />
          </Panel>
          <Panel title="Verified revenue by day · last 30 days">
            <DailyBars data={revenueTrend} money empty="No verified payments in the last 30 days." />
          </Panel>
          <Panel title="Most rented · last 90 days">
            <TopVehicles data={top} />
          </Panel>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Today's pickups & upcoming" actions={<Link href="/admin/calendar" className="text-xs font-medium text-primary hover:underline">Calendar</Link>}>
          <BookingMiniList
            rows={[...pickups, ...upcoming]}
            when={(b) => (b.pickup_at < tb.end ? `Today ${formatTime(b.pickup_at)}` : `${formatDateShort(b.pickup_at)} ${formatTime(b.pickup_at)}`)}
            empty="No pickups today or in the next 7 days."
          />
        </Panel>
        <Panel title="Returns due" actions={<Link href="/admin/bookings?status=active" className="text-xs font-medium text-primary hover:underline">All active</Link>}>
          <BookingMiniList
            rows={returnsAll.slice(0, 8)}
            when={(b) => (b.return_at < nowIso ? `Overdue · ${formatRelative(b.return_at)}` : b.return_at < tb.end ? `Today ${formatTime(b.return_at)}` : formatDateTime(b.return_at))}
            danger={(b) => b.return_at < nowIso}
            anchor="#return"
            empty="No scooters out on rent."
          />
        </Panel>
        <Panel title="Delivery & collection tasks" actions={<Link href="/admin/deliveries" className="text-xs font-medium text-primary hover:underline">Board</Link>}>
          {taskList.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">No open tasks in the next 7 days.</p>
          ) : (
            <ul className="divide-y">
              {taskList.map((t) => (
                <li key={t.id}>
                  <Link href={`/admin/bookings/${t.booking_id}`} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 hover:text-primary">
                    <span className="min-w-0">
                      <span className="flex items-center gap-1.5 text-sm font-medium">
                        {t.kind === "delivery" ? <Truck className="size-3.5" /> : <Undo2 className="size-3.5" />}
                        {t.booking?.customer_snapshot?.full_name ?? t.booking?.reference}
                      </span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {formatDateShort(t.scheduled_at)} {t.slot || formatTime(t.scheduled_at)} · {t.hotel_name || t.address || "No address"}
                      </span>
                    </span>
                    <DeliveryStatusBadge status={t.status} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title="Recent enquiries" actions={<Link href="/admin/enquiries" className="text-xs font-medium text-primary hover:underline">All enquiries</Link>}>
          {enquiryRows.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">No enquiries yet.</p>
          ) : (
            <ul className="divide-y">
              {enquiryRows.map((e) => (
                <li key={e.id} className="flex items-start justify-between gap-3 py-2.5 first:pt-0">
                  <span className="min-w-0">
                    <span className="flex items-center gap-1.5 text-sm font-medium">
                      <MessageSquare className="size-3.5 text-muted-foreground" /> {e.name}
                      {e.status === "new" && <span className="rounded-full bg-coral px-1.5 text-[10px] font-semibold text-white uppercase">New</span>}
                    </span>
                    <span className="line-clamp-1 text-xs text-muted-foreground">{e.subject || e.message}</span>
                  </span>
                  <span className="shrink-0 text-[11px] text-muted-foreground">{formatRelative(e.created_at)}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}

function BookingMiniList({
  rows,
  when,
  danger,
  empty,
  anchor = "",
}: {
  rows: BookingListRow[];
  when: (b: BookingListRow) => string;
  danger?: (b: BookingListRow) => boolean;
  empty: string;
  anchor?: string;
}) {
  if (rows.length === 0) return <p className="py-6 text-center text-sm text-muted-foreground">{empty}</p>;
  return (
    <ul className="divide-y">
      {rows.map((b) => (
        <li key={b.id}>
          <Link href={`/admin/bookings/${b.id}${anchor}`} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 hover:text-primary">
            <span className="min-w-0">
              <span className="block truncate text-sm font-medium">{b.customer_snapshot?.full_name}</span>
              <span className="block truncate text-xs text-muted-foreground">
                {b.vehicle?.name}
                {b.unit ? ` · ${b.unit.registration_number}` : ""}
                {b.pickup_mode === "delivery" ? " · delivery" : ""}
              </span>
            </span>
            <span className="flex shrink-0 flex-col items-end gap-1">
              <span className={cn("text-xs tabular", danger?.(b) ? "font-medium text-destructive" : "text-muted-foreground")}>{when(b)}</span>
              <BookingStatusBadge status={b.status} />
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
