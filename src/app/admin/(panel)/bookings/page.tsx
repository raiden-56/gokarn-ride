import type { Metadata } from "next";
import Link from "next/link";
import { CalendarCheck, CalendarRange, Plus } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PageHeader } from "@/components/admin/page-header";
import { BookingStatusBadge, PaymentStatusBadge } from "@/components/shared/booking-status-badge";
import { EmptyState } from "@/components/shared/empty-state";
import { Money } from "@/components/shared/money";
import { hasMinRole, requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formatDateTime, formatPhone } from "@/lib/format";
import { BOOKING_STATUS, PAYMENT_STATUS } from "@/lib/status";
import { BOOKING_LIST_SELECT, dayBounds, firstParam, getVehicleOptions, searchTerm } from "@/features/admin/ops/queries";
import { ClearFilters, DateRangeFilter, FilterBar, MultiFilter, Pagination, SearchFilter, SelectFilter } from "@/features/admin/ops/components/url-filters";
import type { BookingListRow } from "@/features/admin/ops/types";
import { nowMs } from "@/features/admin/ops/clock";
import type { BookingStatus, PaymentStatus } from "@/types/db";

export const metadata: Metadata = { title: "Bookings" };

const PAGE_SIZE = 25;

export default async function BookingsPage({ searchParams }: PageProps<"/admin/bookings">) {
  const user = await requireRole("staff", "/admin/bookings");
  const supabase = await createClient();
  const sp = await searchParams;
  const q = searchTerm(firstParam(sp.q));
  const statuses = (firstParam(sp.status) ?? "").split(",").filter((s): s is BookingStatus => s in BOOKING_STATUS);
  const vehicle = firstParam(sp.vehicle);
  const pay = firstParam(sp.pay);
  const from = firstParam(sp.from);
  const to = firstParam(sp.to);
  const page = Math.max(1, Number(firstParam(sp.page)) || 1);
  const isAdmin = hasMinRole(user, "admin");

  let query = supabase.from("bookings").select(BOOKING_LIST_SELECT, { count: "exact" });
  if (statuses.length) query = query.in("status", statuses);
  if (vehicle && /^[0-9a-f-]{36}$/i.test(vehicle)) query = query.eq("vehicle_id", vehicle);
  if (pay && pay in PAYMENT_STATUS) query = query.eq("payment_status", pay as PaymentStatus);
  if (from && /^\d{4}-\d{2}-\d{2}$/.test(from)) query = query.gte("pickup_at", dayBounds(from).start);
  if (to && /^\d{4}-\d{2}-\d{2}$/.test(to)) query = query.lt("pickup_at", dayBounds(to).end);
  if (q) {
    const digits = q.replace(/\D/g, "");
    const ors = [`reference.ilike.*${q}*`, `customer_snapshot->>full_name.ilike.*${q}*`];
    if (digits.length >= 4) ors.push(`customer_snapshot->>phone.ilike.*${digits}*`);
    query = query.or(ors.join(","));
  }
  const sortByPickup = statuses.length > 0 && statuses.every((s) => ["confirmed", "awaiting_payment", "active", "handed_over"].includes(s));
  query = sortByPickup ? query.order(statuses.includes("active") ? "return_at" : "pickup_at", { ascending: true }) : query.order("created_at", { ascending: false });

  const [{ data, count, error }, vehicles] = await Promise.all([query.range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1), getVehicleOptions(supabase)]);
  const rows = (data ?? []) as unknown as BookingListRow[];
  const filtered = !!(q || statuses.length || vehicle || pay || from || to);
  const now = nowMs();

  return (
    <div>
      <PageHeader
        title="Bookings"
        description={isAdmin ? "Every booking, from request to completion." : "Bookings you can access."}
        actions={
          <>
            <Link href="/admin/calendar" className={buttonVariants({ variant: "outline" })}>
              <CalendarRange /> Calendar
            </Link>
            {isAdmin && (
              <Link href="/admin/bookings/new" className={buttonVariants()}>
                <Plus /> New booking
              </Link>
            )}
          </>
        }
      />
      <FilterBar>
        <SearchFilter placeholder="Reference, name or phone" />
        <MultiFilter param="status" label="Status" options={(Object.keys(BOOKING_STATUS) as BookingStatus[]).map((s) => ({ value: s, label: BOOKING_STATUS[s].label }))} />
        <SelectFilter param="vehicle" label="Vehicle" allLabel="All vehicles" options={vehicles.map((v) => ({ value: v.id, label: v.name }))} />
        <SelectFilter param="pay" label="Payment" allLabel="Any payment" options={(Object.keys(PAYMENT_STATUS) as PaymentStatus[]).map((s) => ({ value: s, label: PAYMENT_STATUS[s].label }))} />
        <DateRangeFilter label="Pickup between" />
        <ClearFilters />
      </FilterBar>

      {error && <p className="mb-4 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">Could not load bookings: {error.message}</p>}

      {rows.length === 0 ? (
        <EmptyState
          icon={CalendarCheck}
          title={filtered ? "No bookings match these filters" : "No bookings yet"}
          description={filtered ? "Try a different search or clear the filters." : "Requests from the website, phone and walk-ins will appear here once they come in."}
          action={
            isAdmin && !filtered ? (
              <Link href="/admin/bookings/new" className={buttonVariants({ size: "sm" })}>
                <Plus /> Create a manual booking
              </Link>
            ) : undefined
          }
        />
      ) : (
        <>
          {/* desktop table */}
          <div className="hidden overflow-hidden rounded-xl border bg-card xl:block">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/40 hover:bg-muted/40">
                  <TableHead>Booking</TableHead>
                  <TableHead>Customer</TableHead>
                  <TableHead>Vehicle</TableHead>
                  <TableHead>Pickup → Return</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Total / paid</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((b) => {
                  const overdue = (b.status === "active" || b.status === "handed_over") && new Date(b.return_at).getTime() < now;
                  return (
                    <TableRow key={b.id} className="relative">
                      <TableCell>
                        <Link href={`/admin/bookings/${b.id}`} className="font-mono text-xs font-semibold text-primary after:absolute after:inset-0 hover:underline">
                          {b.reference}
                        </Link>
                        <p className="text-[11px] text-muted-foreground">{formatDateTime(b.created_at)}</p>
                      </TableCell>
                      <TableCell>
                        <p className="max-w-44 truncate font-medium">{b.customer_snapshot?.full_name}</p>
                        <p className="text-xs text-muted-foreground tabular">{formatPhone(b.customer_snapshot?.phone)}</p>
                      </TableCell>
                      <TableCell>
                        <p className="max-w-40 truncate">{b.vehicle?.name}</p>
                        <p className="font-mono text-[11px] text-muted-foreground">{b.unit?.registration_number ?? "—"}</p>
                      </TableCell>
                      <TableCell className="text-xs tabular">
                        <p>{formatDateTime(b.pickup_at)}</p>
                        <p className={overdue ? "font-medium text-destructive" : "text-muted-foreground"}>
                          {formatDateTime(b.return_at)}
                          {overdue ? " · overdue" : ""}
                        </p>
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-col items-start gap-1">
                          <BookingStatusBadge status={b.status} />
                          <PaymentStatusBadge status={b.payment_status} />
                        </div>
                      </TableCell>
                      <TableCell className="text-right">
                        <Money value={b.total_amount} className="font-medium" />
                        <p className="text-xs text-muted-foreground">
                          paid <Money value={b.amount_paid} />
                        </p>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>

          {/* mobile cards */}
          <ul className="space-y-2 md:grid md:grid-cols-2 md:gap-3 md:space-y-0 xl:hidden">
            {rows.map((b) => {
              const overdue = (b.status === "active" || b.status === "handed_over") && new Date(b.return_at).getTime() < now;
              return (
                <li key={b.id}>
                  <Link href={`/admin/bookings/${b.id}`} className="block space-y-2 rounded-xl border bg-card p-3 active:bg-muted/50">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate font-medium">{b.customer_snapshot?.full_name}</p>
                        <p className="font-mono text-[11px] font-semibold text-primary">{b.reference}</p>
                      </div>
                      <BookingStatusBadge status={b.status} />
                    </div>
                    <p className="text-sm">
                      {b.vehicle?.name}
                      {b.unit ? <span className="font-mono text-xs text-muted-foreground"> · {b.unit.registration_number}</span> : null}
                    </p>
                    <div className="flex items-end justify-between gap-2 text-xs">
                      <div className="tabular text-muted-foreground">
                        <p>Out {formatDateTime(b.pickup_at)}</p>
                        <p className={overdue ? "font-medium text-destructive" : undefined}>Back {formatDateTime(b.return_at)}</p>
                      </div>
                      <div className="text-right">
                        <Money value={b.total_amount} className="text-sm font-semibold" />
                        <div className="mt-0.5">
                          <PaymentStatusBadge status={b.payment_status} />
                        </div>
                      </div>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
          <Pagination page={page} pageSize={PAGE_SIZE} total={count ?? rows.length} />
        </>
      )}
    </div>
  );
}
