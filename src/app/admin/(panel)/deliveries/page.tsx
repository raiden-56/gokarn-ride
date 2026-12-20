import type { Metadata } from "next";
import { Truck } from "lucide-react";
import { PageHeader, StatCard } from "@/components/admin/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { hasPermission, requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formatDateKey } from "@/lib/format";
import { addDaysToKey, localDateKey, todayKey } from "@/lib/time";
import { dayBounds, firstParam, getStaffOptions } from "@/features/admin/ops/queries";
import { DeliveryTaskCard, type DeliveryTaskView } from "@/features/admin/ops/components/delivery-task";
import { FilterBar, ParamTabs, SelectFilter } from "@/features/admin/ops/components/url-filters";
import type { DeliveryTask } from "@/types/db";

export const metadata: Metadata = { title: "Deliveries" };

const OPEN = ["not_assigned", "assigned", "out_for_delivery", "collection_scheduled"];
const DONE = ["delivered", "collected", "completed"];

type Row = DeliveryTask & {
  booking: {
    id: string;
    reference: string;
    status: string;
    customer_snapshot: { full_name?: string; phone?: string } | null;
    vehicle: { name: string } | null;
    unit: { registration_number: string } | null;
  } | null;
  zone: { name: string } | null;
};

export default async function DeliveriesPage({ searchParams }: PageProps<"/admin/deliveries">) {
  const user = await requireRole("staff", "/admin/deliveries");
  const supabase = await createClient();
  const sp = await searchParams;
  const when = firstParam(sp.when) ?? "today";
  const kind = firstParam(sp.kind);
  const state = firstParam(sp.state);
  const mine = firstParam(sp.mine) === "1";
  const canManage = hasPermission(user, "deliveries.manage");

  const today = todayKey();
  const todayB = dayBounds(today);
  const tomorrowB = dayBounds(addDaysToKey(today, 1));

  let q = supabase
    .from("delivery_tasks")
    .select(
      "*, zone:delivery_zones!delivery_tasks_zone_id_fkey(name), booking:bookings!delivery_tasks_booking_id_fkey(id,reference,status,customer_snapshot,vehicle:vehicles!bookings_vehicle_id_fkey(name),unit:fleet_units!bookings_unit_id_fkey(registration_number))",
    );
  if (when === "today") q = q.lt("scheduled_at", todayB.end).or(`scheduled_at.gte.${todayB.start},status.in.(${OPEN.join(",")})`);
  else if (when === "tomorrow") q = q.gte("scheduled_at", tomorrowB.start).lt("scheduled_at", tomorrowB.end);
  else if (when === "upcoming") q = q.gte("scheduled_at", todayB.start);
  else if (when === "past") q = q.lt("scheduled_at", todayB.start);
  if (kind === "delivery" || kind === "collection") q = q.eq("kind", kind);
  if (state === "open") q = q.in("status", OPEN);
  else if (state === "done") q = q.in("status", DONE);
  if (mine) q = q.eq("assigned_to", user.id);
  q = q.order("scheduled_at", { ascending: when !== "past" }).limit(200);

  const [{ data, error }, staff, todayCounts] = await Promise.all([
    q,
    getStaffOptions(supabase),
    supabase.from("delivery_tasks").select("kind, status").gte("scheduled_at", todayB.start).lt("scheduled_at", todayB.end),
  ]);
  const rows = (data ?? []) as unknown as Row[];
  const tc = (todayCounts.data ?? []) as { kind: string; status: string }[];
  const views: DeliveryTaskView[] = rows.map((t) => ({
    ...t,
    zone: t.zone?.name ?? null,
    booking: t.booking
      ? {
          reference: t.booking.reference,
          status: t.booking.status,
          customer_name: t.booking.customer_snapshot?.full_name ?? "",
          customer_phone: t.booking.customer_snapshot?.phone ?? "",
          vehicle: t.booking.vehicle?.name ?? "",
          unit: t.booking.unit?.registration_number ?? null,
        }
      : null,
  }));

  const groups = new Map<string, DeliveryTaskView[]>();
  for (const v of views) {
    const k = localDateKey(new Date(v.scheduled_at));
    groups.set(k, [...(groups.get(k) ?? []), v]);
  }

  return (
    <div>
      <PageHeader title="Deliveries & collections" description="Hotel drop-offs and pick-ups. Tasks are created automatically when a delivery booking is approved." />
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard label="Deliveries today" value={tc.filter((t) => t.kind === "delivery").length} />
        <StatCard label="Collections today" value={tc.filter((t) => t.kind === "collection").length} />
        <StatCard label="Still open today" value={tc.filter((t) => OPEN.includes(t.status)).length} tone={tc.some((t) => OPEN.includes(t.status)) ? "warning" : "default"} />
        <StatCard label="Done today" value={tc.filter((t) => DONE.includes(t.status)).length} tone="brand" />
      </div>
      <div className="mb-3">
        <ParamTabs
          param="when"
          defaultValue="today"
          options={[
            { value: "today", label: "Today & overdue" },
            { value: "tomorrow", label: "Tomorrow" },
            { value: "upcoming", label: "Upcoming" },
            { value: "past", label: "Past" },
          ]}
        />
      </div>
      <FilterBar>
        <SelectFilter
          param="kind"
          label="Type"
          allLabel="Deliveries & collections"
          options={[
            { value: "delivery", label: "Deliveries" },
            { value: "collection", label: "Collections" },
          ]}
        />
        <SelectFilter
          param="state"
          label="Status"
          allLabel="Any status"
          options={[
            { value: "open", label: "Open" },
            { value: "done", label: "Done" },
          ]}
        />
        <SelectFilter param="mine" label="Assigned" allLabel="Everyone" options={[{ value: "1", label: "Assigned to me" }]} />
      </FilterBar>
      {error && <p className="mb-4 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{error.message}</p>}
      {views.length === 0 ? (
        <EmptyState
          icon={Truck}
          title={when === "today" ? "No deliveries or collections today" : "No tasks here"}
          description="Approve a booking with hotel delivery and its delivery and collection tasks appear here with the address, map link and contact."
        />
      ) : (
        <div className="space-y-6">
          {[...groups.entries()].map(([day, list]) => (
            <section key={day} className="space-y-3">
              <h2 className="text-sm font-semibold">
                {day === today ? "Today" : day === addDaysToKey(today, 1) ? "Tomorrow" : formatDateKey(day, { weekday: "long", day: "numeric", month: "short" })}
                <span className="ml-2 text-xs font-normal text-muted-foreground">{list.length}</span>
              </h2>
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {list.map((t) => (
                  <DeliveryTaskCard key={t.id} task={t} staff={staff} canManage={canManage} currentUserId={user.id} />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
