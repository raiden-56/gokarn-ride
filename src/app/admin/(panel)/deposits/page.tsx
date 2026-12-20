import type { Metadata } from "next";
import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { PageHeader, StatCard } from "@/components/admin/page-header";
import { BookingStatusBadge, DepositStatusBadge } from "@/components/shared/booking-status-badge";
import { EmptyState } from "@/components/shared/empty-state";
import { Money } from "@/components/shared/money";
import { hasPermission, requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formatDateTime, formatINR } from "@/lib/format";
import { firstParam } from "@/features/admin/ops/queries";
import { DepositActions } from "@/features/admin/ops/components/payment-tools";
import { ParamTabs } from "@/features/admin/ops/components/url-filters";
import { PAYMENT_METHOD_LABEL } from "@/features/admin/ops/types";
import type { BookingStatus, DepositStatus, SecurityDeposit } from "@/types/db";

export const metadata: Metadata = { title: "Deposits" };

type Row = SecurityDeposit & {
  booking: { id: string; reference: string; status: BookingStatus; return_at: string; customer_snapshot: { full_name?: string } | null; vehicle: { name: string } | null } | null;
};

const TABS: { value: string; label: string; statuses: DepositStatus[] | null }[] = [
  { value: "held", label: "Held now", statuses: ["collected", "refund_pending"] },
  { value: "refund_pending", label: "Refund pending", statuses: ["refund_pending"] },
  { value: "pending", label: "To collect", statuses: ["pending"] },
  { value: "settled", label: "Settled", statuses: ["refunded", "partially_refunded", "forfeited"] },
  { value: "all", label: "All", statuses: null },
];

export default async function DepositsPage({ searchParams }: PageProps<"/admin/deposits">) {
  const user = await requireRole("staff", "/admin/deposits");
  const supabase = await createClient();
  const sp = await searchParams;
  const tab = TABS.find((t) => t.value === firstParam(sp.tab)) ?? TABS[0];
  const canRecord = hasPermission(user, "payments.record");
  const canVerify = hasPermission(user, "payments.verify");

  let q = supabase
    .from("security_deposits")
    .select("*, booking:bookings!security_deposits_booking_id_fkey(id,reference,status,return_at,customer_snapshot,vehicle:vehicles!bookings_vehicle_id_fkey(name))")
    .order("created_at", { ascending: false })
    .limit(200);
  if (tab.statuses) q = q.in("status", tab.statuses);
  const [{ data, error }, summary] = await Promise.all([q, supabase.from("security_deposits").select("status, amount_collected, deduction_amount, refund_amount, amount_required")]);
  let rows = (data ?? []) as unknown as Row[];
  // "To collect" only makes sense for bookings that are still going ahead.
  if (tab.value === "pending") rows = rows.filter((r) => r.booking && ["awaiting_payment", "confirmed", "handed_over", "active"].includes(r.booking.status));

  const all = (summary.data ?? []) as Pick<SecurityDeposit, "status" | "amount_collected" | "deduction_amount" | "refund_amount" | "amount_required">[];
  const held = all.filter((d) => d.status === "collected" || d.status === "refund_pending");
  const heldTotal = held.reduce((n, d) => n + Number(d.amount_collected), 0);
  const refundDue = all.filter((d) => d.status === "refund_pending").reduce((n, d) => n + Math.max(0, Number(d.amount_collected) - Number(d.deduction_amount)), 0);
  const deducted = all.reduce((n, d) => n + Number(d.deduction_amount), 0);
  const refunded = all.filter((d) => ["refunded", "partially_refunded"].includes(d.status)).reduce((n, d) => n + Number(d.refund_amount), 0);

  return (
    <div>
      <PageHeader title="Security deposits" description="Refundable deposits are kept separate from rental revenue. Refunds need payment-verification rights." />
      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard label="Held right now" value={formatINR(heldTotal)} hint={`${held.length} deposit${held.length === 1 ? "" : "s"}`} tone="brand" />
        <StatCard label="Refunds due" value={formatINR(refundDue)} hint={`${all.filter((d) => d.status === "refund_pending").length} after return`} tone={refundDue > 0 ? "warning" : "default"} />
        <StatCard label="Deducted (all time)" value={formatINR(deducted)} />
        <StatCard label="Refunded (all time)" value={formatINR(refunded)} />
      </div>
      <div className="mb-4">
        <ParamTabs param="tab" defaultValue="held" options={TABS.map((t) => ({ value: t.value, label: t.label }))} />
      </div>
      {error && <p className="mb-4 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{error.message}</p>}
      {rows.length === 0 ? (
        <EmptyState icon={ShieldCheck} title="No deposits here" description="Deposits are created when a booking is approved and collected at handover." />
      ) : (
        <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {rows.map((d) => {
            const info = {
              amount_required: Number(d.amount_required),
              amount_collected: Number(d.amount_collected),
              deduction_amount: Number(d.deduction_amount),
              refund_amount: Number(d.refund_amount),
              status: d.status,
            };
            const toRefund = Math.max(0, info.amount_collected - info.deduction_amount);
            return (
              <li key={d.id} className="flex flex-col gap-3 rounded-xl border bg-card p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{d.booking?.customer_snapshot?.full_name ?? "Customer"}</p>
                    {d.booking && (
                      <Link href={`/admin/bookings/${d.booking.id}#deposit`} className="font-mono text-xs font-semibold text-primary hover:underline">
                        {d.booking.reference}
                      </Link>
                    )}
                    <p className="text-xs text-muted-foreground">
                      {d.booking?.vehicle?.name}
                      {d.booking ? ` · due back ${formatDateTime(d.booking.return_at)}` : ""}
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <DepositStatusBadge status={d.status} />
                    {d.booking && <BookingStatusBadge status={d.booking.status} />}
                  </div>
                </div>
                <dl className="grid grid-cols-3 gap-2 text-sm">
                  <div>
                    <dt className="text-[11px] text-muted-foreground">Collected</dt>
                    <dd>
                      <Money value={d.amount_collected} className="font-semibold" />
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-muted-foreground">Deducted</dt>
                    <dd>
                      <Money value={d.deduction_amount} />
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-muted-foreground">{d.refunded_at ? "Refunded" : "To refund"}</dt>
                    <dd>
                      <Money value={d.refunded_at ? d.refund_amount : toRefund} className="font-semibold" />
                    </dd>
                  </div>
                </dl>
                <p className="text-xs text-muted-foreground">
                  {d.status === "pending"
                    ? `Required ${formatINR(d.amount_required)}`
                    : d.collected_at
                      ? `Collected ${formatDateTime(d.collected_at)}${d.method ? ` · ${PAYMENT_METHOD_LABEL[d.method]}` : ""}${d.transaction_ref ? ` · ${d.transaction_ref}` : ""}`
                      : ""}
                  {d.refunded_at ? ` · refunded ${formatDateTime(d.refunded_at)}${d.refund_ref ? ` (${d.refund_ref})` : ""}` : ""}
                </p>
                {d.deduction_reason && <p className="rounded-md bg-muted/60 px-2 py-1 text-xs">Deduction: {d.deduction_reason}</p>}
                {d.booking && (canRecord || canVerify) && (
                  <div className="mt-auto border-t pt-3">
                    <DepositActions
                      bookingId={d.booking.id}
                      deposit={info}
                      canRecord={canRecord && ["awaiting_payment", "confirmed", "handed_over", "active", "returned"].includes(d.booking.status)}
                      canVerify={canVerify}
                    />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
