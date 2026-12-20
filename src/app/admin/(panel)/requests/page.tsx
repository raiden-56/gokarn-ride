import type { Metadata } from "next";
import Link from "next/link";
import { Inbox, Plus } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { PageHeader } from "@/components/admin/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PENDING_REQUEST_STATUSES } from "@/lib/status";
import {
  BOOKING_LIST_SELECT,
  firstParam,
  getActiveTemplates,
  getBusinessSettings,
  getProfileNames,
  getVehicleOptions,
  isWhatsAppCloudEnabled,
  renderBookingTemplates,
} from "@/features/admin/ops/queries";
import { RequestsBoard, type RequestView } from "@/features/admin/ops/components/requests-board";
import { ParamTabs } from "@/features/admin/ops/components/url-filters";
import { SOURCE_LABEL, type BookingListRow, type UnitOption } from "@/features/admin/ops/types";
import type { BookingItem, BookingNote, BookingStatus, Customer } from "@/types/db";

export const metadata: Metadata = { title: "Booking requests" };

type Row = BookingListRow & { customer: Pick<Customer, "id" | "verification_status" | "is_blocked" | "email"> | null };

export default async function RequestsPage({ searchParams }: PageProps<"/admin/requests">) {
  await requireRole("admin", "/admin/requests");
  const supabase = await createClient();
  const sp = await searchParams;
  const tab = firstParam(sp.status) ?? "all";

  const [{ data }, settings, templates, vehicles, zones, extras] = await Promise.all([
    supabase
      .from("bookings")
      .select(`${BOOKING_LIST_SELECT}, customer:customers!bookings_customer_id_fkey(id,verification_status,is_blocked,email)`)
      .in("status", PENDING_REQUEST_STATUSES)
      .order("created_at", { ascending: false })
      .limit(200),
    getBusinessSettings(supabase),
    getActiveTemplates(supabase),
    getVehicleOptions(supabase),
    supabase.from("delivery_zones").select("id, name").order("sort_order"),
    supabase.from("rental_extras").select("id, name, max_quantity").order("sort_order"),
  ]);
  const all = (data ?? []) as unknown as Row[];
  const counts = {
    all: all.length,
    new_request: all.filter((r) => r.status === "new_request").length,
    pending_confirmation: all.filter((r) => r.status === "pending_confirmation").length,
    quotation_sent: all.filter((r) => r.status === "quotation_sent").length,
  };
  const rows = tab === "all" ? all : all.filter((r) => r.status === (tab as BookingStatus));
  const ids = rows.map((r) => r.id);
  const customerIds = [...new Set(rows.map((r) => r.customer_id))];

  const [items, notes, history, units] = await Promise.all([
    ids.length ? supabase.from("booking_items").select("*").in("booking_id", ids).order("sort_order") : Promise.resolve({ data: [] }),
    ids.length ? supabase.from("booking_notes").select("*").in("booking_id", ids).order("created_at", { ascending: false }) : Promise.resolve({ data: [] }),
    customerIds.length ? supabase.from("bookings").select("customer_id").in("customer_id", customerIds).not("status", "in", "(new_request,pending_confirmation,quotation_sent)") : Promise.resolve({ data: [] }),
    Promise.all(rows.map((r) => supabase.rpc("get_available_units", { p_vehicle_id: r.vehicle_id, p_start: r.pickup_at, p_end: r.return_at, p_exclude_booking: r.id }))),
  ]);
  const itemRows = (items.data ?? []) as BookingItem[];
  const noteRows = (notes.data ?? []) as BookingNote[];
  const names = await getProfileNames(supabase, noteRows.map((n) => n.author_id));
  const pastCount = new Map<string, number>();
  for (const h of (history.data ?? []) as { customer_id: string }[]) pastCount.set(h.customer_id, (pastCount.get(h.customer_id) ?? 0) + 1);
  const zoneRows = (zones.data ?? []) as { id: string; name: string }[];
  const extraRows = (extras.data ?? []) as { id: string; name: string; max_quantity: number }[];
  const zoneName = (id: string | null) => zoneRows.find((z) => z.id === id)?.name ?? null;
  const tpl = templates.filter((t) => ["quotation_sent", "request_received", "booking_approved"].includes(t.key));

  const views: RequestView[] = rows.map((r, idx) => ({
    id: r.id,
    reference: r.reference,
    status: r.status,
    source: SOURCE_LABEL[r.source],
    created_at: r.created_at,
    customer: {
      name: r.customer_snapshot?.full_name ?? "Customer",
      phone: r.customer_snapshot?.phone ?? "",
      email: r.customer?.email ?? r.customer_snapshot?.email ?? null,
      verification: r.customer?.verification_status ?? null,
      blocked: r.customer?.is_blocked ?? false,
      pastBookings: pastCount.get(r.customer_id) ?? 0,
    },
    vehicle_id: r.vehicle_id,
    vehicle_name: r.vehicle?.name ?? "Vehicle",
    pickup_at: r.pickup_at,
    return_at: r.return_at,
    pickup_mode: r.pickup_mode,
    return_mode: r.return_mode,
    pickup_zone_id: r.pickup_zone_id,
    return_zone_id: r.return_zone_id,
    pickup_zone: zoneName(r.pickup_zone_id),
    return_zone: zoneName(r.return_zone_id),
    delivery_details: r.delivery_details,
    collection_details: r.collection_details,
    riders: r.riders,
    extras: r.extras ?? [],
    extras_label: (r.extras ?? [])
      .filter((e) => e.quantity > 0)
      .map((e) => `${extraRows.find((x) => x.id === e.extra_id)?.name ?? "Extra"} × ${e.quantity}`)
      .join(", "),
    coupon_code: r.coupon_code,
    special_instructions: r.special_instructions,
    chargeable_days: Number(r.chargeable_days),
    total_amount: Number(r.total_amount),
    deposit_amount: Number(r.deposit_amount),
    advance_required: Number(r.advance_required),
    quote_version: r.quote_version,
    quote_valid_until: r.quote_valid_until,
    alternative: r.alternative_proposal as RequestView["alternative"],
    items: itemRows
      .filter((i) => i.booking_id === r.id)
      .map((i) => ({ kind: i.kind, label: i.label, date: i.service_date, category: i.category, quantity: Number(i.quantity), unit_amount: Number(i.unit_amount), amount: Number(i.amount) })),
    freeUnits: ((units[idx]?.data ?? []) as UnitOption[]).map((u) => ({ id: u.id, registration_number: u.registration_number, nickname: u.nickname, color: u.color })),
    templates: renderBookingTemplates(r, tpl, settings),
    notes: noteRows
      .filter((n) => n.booking_id === r.id)
      .slice(0, 5)
      .map((n) => ({ id: n.id, body: n.body, author: n.author_id ? names[n.author_id] ?? "Staff" : "System", created_at: n.created_at })),
  }));

  return (
    <div>
      <PageHeader
        title="Booking requests"
        description={`Review, quote and approve. Approving holds a scooter for ${settings.hold_expiry_hours} h while the advance is paid.`}
        actions={
          <Link href="/admin/bookings/new" className={buttonVariants({ variant: "outline" })}>
            <Plus /> Manual booking
          </Link>
        }
      />
      <div className="mb-4">
        <ParamTabs
          param="status"
          defaultValue="all"
          options={[
            { value: "all", label: "All open", count: counts.all },
            { value: "new_request", label: "New", count: counts.new_request },
            { value: "pending_confirmation", label: "Under review", count: counts.pending_confirmation },
            { value: "quotation_sent", label: "Quotation sent", count: counts.quotation_sent },
          ]}
        />
      </div>
      {views.length === 0 ? (
        <EmptyState
          icon={Inbox}
          title={tab === "all" ? "No open requests" : "Nothing in this list"}
          description={tab === "all" ? "You're all caught up. New website, phone and WhatsApp requests will appear here instantly." : "Switch tabs to see other requests."}
          action={
            <Link href="/admin/bookings/new" className={buttonVariants({ size: "sm", variant: "outline" })}>
              <Plus /> Create a booking from a call
            </Link>
          }
        />
      ) : (
        <RequestsBoard
          requests={views}
          holdHours={settings.hold_expiry_hours}
          vehicles={vehicles}
          zones={zoneRows}
          extras={extraRows}
          cloudEnabled={isWhatsAppCloudEnabled()}
        />
      )}
    </div>
  );
}
