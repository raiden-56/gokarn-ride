import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { ArrowLeft } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formatDate, formatDateKey, formatDateTime, formatDays, formatINR, formatPhone } from "@/lib/format";
import { BOOKING_STATUS, DEPOSIT_STATUS } from "@/lib/status";
import { getBusinessSettings } from "@/features/admin/ops/queries";
import { BOOKING_DETAIL_SELECT, type BookingDetailRow } from "@/features/admin/ops/booking-detail-data";
import { PrintButton } from "@/features/admin/ops/components/print-button";
import { PAYMENT_KIND_LABEL, PAYMENT_METHOD_LABEL } from "@/features/admin/ops/types";
import type { BookingItem, Payment, Refund, SecurityDeposit } from "@/types/db";

export const metadata: Metadata = { title: "Invoice" };

const PRINT_CSS = `
@media print {
  @page { size: A4; margin: 14mm; }
  html, body { background: #fff !important; }
  aside, header, nav, .no-print { display: none !important; }
  body > div, main { padding: 0 !important; margin: 0 !important; max-width: none !important; background: #fff !important; }
  .lg\\:pl-64 { padding-left: 0 !important; }
  .invoice-sheet { border: none !important; box-shadow: none !important; padding: 0 !important; }
}`;

export default async function InvoicePage({ params }: PageProps<"/admin/bookings/[id]/invoice">) {
  const { id } = await params;
  await requireRole("staff", `/admin/bookings/${id}/invoice`);
  if (!z.uuid().safeParse(id).success) notFound();
  const supabase = await createClient();
  const { data } = await supabase.from("bookings").select(BOOKING_DETAIL_SELECT).eq("id", id).maybeSingle();
  if (!data) notFound();
  const b = data as unknown as BookingDetailRow;
  const [items, payments, deposit, refunds, settings] = await Promise.all([
    supabase.from("booking_items").select("*").eq("booking_id", id).order("sort_order"),
    supabase.from("payments").select("*").eq("booking_id", id).eq("verification_status", "verified").order("paid_at"),
    supabase.from("security_deposits").select("*").eq("booking_id", id).maybeSingle(),
    supabase.from("refunds").select("*").eq("booking_id", id).eq("status", "processed").order("processed_at"),
    getBusinessSettings(supabase),
  ]);
  const lines = (items.data ?? []) as BookingItem[];
  const paid = (payments.data ?? []) as Payment[];
  const dep = (deposit.data ?? null) as SecurityDeposit | null;
  const refundRows = (refunds.data ?? []) as Refund[];
  const total = Number(b.total_amount);
  const paidTotal = Number(b.amount_paid);
  const refunded = Number(b.amount_refunded);
  const balance = Math.max(0, total - paidTotal);
  const isReceipt = balance === 0 && paidTotal > 0;
  const customerName = b.customer?.full_name ?? b.customer_snapshot?.full_name ?? "";
  const customerPhone = b.customer?.phone ?? b.customer_snapshot?.phone ?? null;

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <style>{PRINT_CSS}</style>
      <div className="no-print flex items-center justify-between gap-3">
        <Link href={`/admin/bookings/${b.id}`} className={buttonVariants({ variant: "ghost", size: "sm" })}>
          <ArrowLeft /> Back to booking
        </Link>
        <PrintButton label={isReceipt ? "Print receipt" : "Print invoice"} />
      </div>

      <article className="invoice-sheet space-y-8 rounded-xl border bg-white p-6 text-[13px] text-neutral-900 shadow-sm sm:p-10">
        <header className="flex flex-col justify-between gap-6 sm:flex-row">
          <div className="space-y-1">
            <p className="font-display text-2xl font-semibold text-[#176b59]">{settings.business_name}</p>
            {settings.tagline && <p className="text-neutral-500">{settings.tagline}</p>}
            <p className="max-w-xs whitespace-pre-line text-neutral-600">{settings.shop_address}</p>
            <p className="text-neutral-600">
              {settings.phone}
              {settings.email ? ` · ${settings.email}` : ""}
            </p>
          </div>
          <div className="space-y-1 sm:text-right">
            <p className="font-display text-xl font-semibold">{isReceipt ? "Receipt" : "Invoice"}</p>
            <p>
              <span className="text-neutral-500">Booking</span> <span className="font-mono font-semibold">{b.reference}</span>
            </p>
            <p>
              <span className="text-neutral-500">Date</span> {formatDate(new Date())}
            </p>
            <p>
              <span className="text-neutral-500">Status</span> {BOOKING_STATUS[b.status].label}
            </p>
          </div>
        </header>

        <section className="grid gap-6 sm:grid-cols-2">
          <div>
            <p className="mb-1 text-[11px] font-semibold tracking-wider text-neutral-500 uppercase">Billed to</p>
            <p className="font-medium">{customerName}</p>
            <p className="text-neutral-600">{formatPhone(customerPhone)}</p>
            {(b.customer?.email ?? b.customer_snapshot?.email) && <p className="text-neutral-600">{b.customer?.email ?? b.customer_snapshot?.email}</p>}
          </div>
          <div>
            <p className="mb-1 text-[11px] font-semibold tracking-wider text-neutral-500 uppercase">Rental</p>
            <p className="font-medium">
              {b.vehicle?.name}
              {b.unit ? ` · ${b.unit.registration_number}` : ""}
            </p>
            <p className="text-neutral-600">
              {formatDateTime(b.pickup_at)} → {formatDateTime(b.return_at)}
            </p>
            <p className="text-neutral-600">
              {formatDays(Number(b.chargeable_days))} · {b.pickup_mode === "delivery" ? "Delivered" : "Shop pickup"} / {b.return_mode === "delivery" ? "Collected" : "Shop return"}
            </p>
          </div>
        </section>

        <section>
          <table className="w-full border-collapse">
            <thead>
              <tr className="border-b border-neutral-300 text-left text-[11px] tracking-wider text-neutral-500 uppercase">
                <th className="py-2 font-semibold">Description</th>
                <th className="py-2 text-right font-semibold">Qty</th>
                <th className="py-2 text-right font-semibold">Rate</th>
                <th className="py-2 text-right font-semibold">Amount</th>
              </tr>
            </thead>
            <tbody>
              {lines.map((i) => (
                <tr key={i.id} className="border-b border-neutral-100 align-top">
                  <td className="py-1.5 pr-3">
                    {i.service_date ? `${formatDateKey(i.service_date)} · ` : ""}
                    {i.label}
                  </td>
                  <td className="py-1.5 text-right tabular">{Number(i.quantity)}</td>
                  <td className="py-1.5 text-right tabular">{formatINR(i.unit_amount, true)}</td>
                  <td className="py-1.5 text-right tabular">{formatINR(i.amount, true)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={3} className="pt-3 text-right font-semibold">
                  Rental total
                </td>
                <td className="pt-3 text-right text-base font-semibold tabular">{formatINR(total, true)}</td>
              </tr>
            </tfoot>
          </table>
        </section>

        <section className="grid gap-6 sm:grid-cols-2">
          <div>
            <p className="mb-2 text-[11px] font-semibold tracking-wider text-neutral-500 uppercase">Payments received</p>
            {paid.length === 0 ? (
              <p className="text-neutral-500">No verified payments yet.</p>
            ) : (
              <ul className="space-y-1">
                {paid.map((p) => (
                  <li key={p.id} className="flex justify-between gap-3">
                    <span>
                      {formatDate(p.paid_at)} · {PAYMENT_KIND_LABEL[p.kind]} · {PAYMENT_METHOD_LABEL[p.method]}
                      {p.transaction_ref ? ` (${p.transaction_ref})` : ""}
                    </span>
                    <span className="tabular">{formatINR(p.amount, true)}</span>
                  </li>
                ))}
              </ul>
            )}
            {refundRows.length > 0 && (
              <ul className="mt-2 space-y-1 text-neutral-600">
                {refundRows.map((r) => (
                  <li key={r.id} className="flex justify-between gap-3">
                    <span>Refund · {r.processed_at ? formatDate(r.processed_at) : ""}</span>
                    <span className="tabular">− {formatINR(r.amount, true)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="space-y-1 rounded-lg bg-neutral-50 p-4">
            <div className="flex justify-between">
              <span>Rental total</span>
              <span className="tabular">{formatINR(total, true)}</span>
            </div>
            <div className="flex justify-between">
              <span>Paid</span>
              <span className="tabular">{formatINR(paidTotal, true)}</span>
            </div>
            {refunded > 0 && (
              <div className="flex justify-between">
                <span>Refunded</span>
                <span className="tabular">− {formatINR(refunded, true)}</span>
              </div>
            )}
            <div className="flex justify-between border-t border-neutral-200 pt-1 text-base font-semibold">
              <span>Balance due</span>
              <span className="tabular">{formatINR(balance, true)}</span>
            </div>
          </div>
        </section>

        <section className="rounded-lg border border-neutral-200 p-4">
          <p className="mb-2 text-[11px] font-semibold tracking-wider text-neutral-500 uppercase">Refundable security deposit (separate from rental)</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div>
              <p className="text-neutral-500">Required</p>
              <p className="tabular">{formatINR(dep?.amount_required ?? b.deposit_amount)}</p>
            </div>
            <div>
              <p className="text-neutral-500">Collected</p>
              <p className="tabular">{formatINR(dep?.amount_collected ?? 0)}</p>
            </div>
            <div>
              <p className="text-neutral-500">Deducted</p>
              <p className="tabular">{formatINR(dep?.deduction_amount ?? 0)}</p>
            </div>
            <div>
              <p className="text-neutral-500">{dep?.refunded_at ? "Refunded" : "Status"}</p>
              <p className="tabular">{dep?.refunded_at ? formatINR(dep.refund_amount) : DEPOSIT_STATUS[dep?.status ?? "pending"].label}</p>
            </div>
          </div>
          {dep?.deduction_reason && <p className="mt-2 text-neutral-600">Deduction: {dep.deduction_reason}</p>}
        </section>

        <footer className="space-y-1 border-t border-neutral-200 pt-4 text-[11px] text-neutral-500">
          {settings.upi_id && balance > 0 && (
            <p>
              Pay the balance by UPI to <span className="font-medium text-neutral-700">{settings.upi_id}</span>
              {settings.upi_payee_name ? ` (${settings.upi_payee_name})` : ""} quoting {b.reference}.
            </p>
          )}
          <p>Thank you for riding with {settings.business_name}. This is a computer-generated document.</p>
        </footer>
      </article>
    </div>
  );
}
