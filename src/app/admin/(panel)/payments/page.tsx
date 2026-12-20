import type { Metadata } from "next";
import Link from "next/link";
import { FileText, IndianRupee, ShieldAlert } from "lucide-react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PageHeader, Panel } from "@/components/admin/page-header";
import { VerificationBadge } from "@/components/shared/booking-status-badge";
import { EmptyState } from "@/components/shared/empty-state";
import { Money } from "@/components/shared/money";
import { hasPermission, requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formatDateTime, formatINR } from "@/lib/format";
import { VERIFICATION_STATUS } from "@/lib/status";
import { dayBounds, firstParam, getProfileNames } from "@/features/admin/ops/queries";
import { PrivateFileLink } from "@/features/admin/ops/components/kit";
import { VerifyPaymentButtons } from "@/features/admin/ops/components/payment-tools";
import { RecordPaymentLookup } from "@/features/admin/ops/components/payment-lookup";
import { ClearFilters, DateRangeFilter, FilterBar, Pagination, SelectFilter } from "@/features/admin/ops/components/url-filters";
import { PAYMENT_KIND_LABEL, PAYMENT_METHOD_LABEL } from "@/features/admin/ops/types";
import type { Payment, PaymentMethod, VerificationStatus } from "@/types/db";

export const metadata: Metadata = { title: "Payments" };

const PAGE_SIZE = 30;
const PAYMENT_SELECT = "*, booking:bookings!payments_booking_id_fkey(id,reference,customer_snapshot)";
type Row = Payment & { booking: { id: string; reference: string; customer_snapshot: { full_name?: string } | null } | null };

export default async function PaymentsPage({ searchParams }: PageProps<"/admin/payments">) {
  const user = await requireRole("staff", "/admin/payments");
  const supabase = await createClient();
  const sp = await searchParams;
  const v = firstParam(sp.v);
  const method = firstParam(sp.method);
  const from = firstParam(sp.from);
  const to = firstParam(sp.to);
  const page = Math.max(1, Number(firstParam(sp.page)) || 1);
  const canVerify = hasPermission(user, "payments.verify");
  const canRecord = hasPermission(user, "payments.record");

  type Filterable = { eq(c: string, v: string): Filterable; gte(c: string, v: string): Filterable; lt(c: string, v: string): Filterable };
  const apply = <Q,>(q: Q): Q => {
    let x = q as unknown as Filterable;
    if (v && v in VERIFICATION_STATUS) x = x.eq("verification_status", v);
    if (method && method in PAYMENT_METHOD_LABEL) x = x.eq("method", method);
    if (from && /^\d{4}-\d{2}-\d{2}$/.test(from)) x = x.gte("paid_at", dayBounds(from).start);
    if (to && /^\d{4}-\d{2}-\d{2}$/.test(to)) x = x.lt("paid_at", dayBounds(to).end);
    return x as unknown as Q;
  };

  const [ledger, pendingQ, totalsQ] = await Promise.all([
    apply(supabase.from("payments").select(PAYMENT_SELECT, { count: "exact" }))
      .order("paid_at", { ascending: false })
      .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1),
    supabase.from("payments").select(PAYMENT_SELECT).eq("verification_status", "pending").order("paid_at").limit(50),
    apply(supabase.from("payments").select("method, amount, verification_status")).limit(5000),
  ]);
  const rows = (ledger.data ?? []) as unknown as Row[];
  const pendingRows = (pendingQ.data ?? []) as unknown as Row[];
  const totalsRows = (totalsQ.data ?? []) as { method: PaymentMethod; amount: number; verification_status: VerificationStatus }[];
  const names = await getProfileNames(supabase, [...rows, ...pendingRows].flatMap((p) => [p.recorded_by, p.verified_by]));

  const byMethod = new Map<PaymentMethod, number>();
  let verifiedTotal = 0;
  let pendingTotal = 0;
  for (const t of totalsRows) {
    if (t.verification_status === "verified") {
      byMethod.set(t.method, (byMethod.get(t.method) ?? 0) + Number(t.amount));
      verifiedTotal += Number(t.amount);
    } else if (t.verification_status === "pending") pendingTotal += Number(t.amount);
  }
  const filtered = !!(v || method || from || to);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Payments"
        description="Manual cash, UPI and bank payments. UPI is only counted once verified against the bank / UPI app."
        actions={canRecord ? <RecordPaymentLookup canVerify={canVerify} /> : undefined}
      />

      {pendingRows.length > 0 && (
        <Panel title={`Awaiting verification · ${pendingRows.length}`} description={canVerify ? "Check each UTR in the UPI / bank app before verifying." : "Someone with verification rights needs to check these."}>
          <ul className="divide-y">
            {pendingRows.map((p) => (
              <li key={p.id} className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 md:flex-row md:items-center md:justify-between">
                <div className="min-w-0 space-y-0.5">
                  <p className="flex flex-wrap items-center gap-2 text-sm">
                    <Money value={p.amount} className="font-semibold" />
                    <span className="text-muted-foreground">
                      {PAYMENT_METHOD_LABEL[p.method]} · {PAYMENT_KIND_LABEL[p.kind]}
                    </span>
                    {p.booking && (
                      <Link href={`/admin/bookings/${p.booking.id}#payments`} className="font-mono text-xs font-semibold text-primary hover:underline">
                        {p.booking.reference}
                      </Link>
                    )}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {p.booking?.customer_snapshot?.full_name} · {formatDateTime(p.paid_at)}
                    {p.transaction_ref ? (
                      <>
                        {" · UTR "}
                        <span className="font-mono text-foreground">{p.transaction_ref}</span>
                      </>
                    ) : null}
                    {p.recorded_by ? ` · by ${names[p.recorded_by] ?? "staff"}` : ""}
                  </p>
                  {p.receipt_path && <PrivateFileLink path={p.receipt_path} label="Receipt" />}
                </div>
                {canVerify && <VerifyPaymentButtons paymentId={p.id} amount={Number(p.amount)} />}
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 lg:grid-cols-6">
        <div className="col-span-2 rounded-xl border border-primary/30 bg-primary/[0.04] p-4">
          <p className="text-xs text-muted-foreground">Verified {filtered ? "(filtered)" : "(all time)"}</p>
          <p className="mt-1 font-display text-2xl font-semibold tabular">{formatINR(verifiedTotal)}</p>
          {pendingTotal > 0 && <p className="text-xs text-muted-foreground">+ {formatINR(pendingTotal)} pending</p>}
        </div>
        {(Object.keys(PAYMENT_METHOD_LABEL) as PaymentMethod[])
          .filter((m) => byMethod.has(m) || m === "cash" || m === "upi")
          .map((m) => (
            <div key={m} className="rounded-xl border bg-card p-4">
              <p className="text-xs text-muted-foreground">{PAYMENT_METHOD_LABEL[m]}</p>
              <p className="mt-1 text-lg font-semibold tabular">{formatINR(byMethod.get(m) ?? 0)}</p>
            </div>
          ))}
      </div>

      <div>
        <FilterBar>
          <SelectFilter param="v" label="Verification" allLabel="Any status" options={(Object.keys(VERIFICATION_STATUS) as VerificationStatus[]).map((s) => ({ value: s, label: VERIFICATION_STATUS[s].label }))} />
          <SelectFilter param="method" label="Method" allLabel="Any method" options={(Object.keys(PAYMENT_METHOD_LABEL) as PaymentMethod[]).map((m) => ({ value: m, label: PAYMENT_METHOD_LABEL[m] }))} />
          <DateRangeFilter label="Paid between" />
          <ClearFilters />
        </FilterBar>

        {rows.length === 0 ? (
          <EmptyState
            icon={pendingRows.length ? ShieldAlert : IndianRupee}
            title={filtered ? "No payments match these filters" : "No payments recorded yet"}
            description="Advance and balance payments appear here as soon as they are recorded against a booking."
          />
        ) : (
          <>
            <div className="hidden overflow-hidden rounded-xl border bg-card md:block">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/40 hover:bg-muted/40">
                    <TableHead>Paid</TableHead>
                    <TableHead>Booking</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Reference</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                    <TableHead className="w-10" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((p) => (
                    <TableRow key={p.id}>
                      <TableCell className="text-xs tabular">
                        {formatDateTime(p.paid_at)}
                        <p className="text-muted-foreground">{p.recorded_by ? names[p.recorded_by] ?? "" : ""}</p>
                      </TableCell>
                      <TableCell>
                        {p.booking && (
                          <Link href={`/admin/bookings/${p.booking.id}#payments`} className="font-mono text-xs font-semibold text-primary hover:underline">
                            {p.booking.reference}
                          </Link>
                        )}
                        <p className="max-w-40 truncate text-xs text-muted-foreground">{p.booking?.customer_snapshot?.full_name}</p>
                      </TableCell>
                      <TableCell className="text-sm">
                        {PAYMENT_KIND_LABEL[p.kind]}
                        <p className="text-xs text-muted-foreground">{PAYMENT_METHOD_LABEL[p.method]}</p>
                      </TableCell>
                      <TableCell className="font-mono text-xs">
                        {p.transaction_ref ?? "—"}
                        {p.receipt_path && (
                          <div>
                            <PrivateFileLink path={p.receipt_path} label="Receipt" className="font-sans" />
                          </div>
                        )}
                      </TableCell>
                      <TableCell>
                        <VerificationBadge status={p.verification_status} />
                        {p.rejection_reason && <p className="mt-1 max-w-40 truncate text-xs text-destructive">{p.rejection_reason}</p>}
                      </TableCell>
                      <TableCell className="text-right">
                        <Money value={p.amount} className="font-medium" />
                      </TableCell>
                      <TableCell>
                        {p.booking && (
                          <Link href={`/admin/bookings/${p.booking.id}/invoice`} aria-label="Invoice" className="text-muted-foreground hover:text-primary">
                            <FileText className="size-4" />
                          </Link>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <ul className="space-y-2 md:hidden">
              {rows.map((p) => (
                <li key={p.id} className="space-y-1.5 rounded-xl border bg-card p-3">
                  <div className="flex items-center justify-between gap-2">
                    <Money value={p.amount} className="text-base font-semibold" />
                    <VerificationBadge status={p.verification_status} />
                  </div>
                  <p className="text-sm">
                    {PAYMENT_KIND_LABEL[p.kind]} · {PAYMENT_METHOD_LABEL[p.method]}
                    {p.transaction_ref ? <span className="font-mono text-xs text-muted-foreground"> · {p.transaction_ref}</span> : null}
                  </p>
                  <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                    <span>{formatDateTime(p.paid_at)}</span>
                    {p.booking && (
                      <span className="flex items-center gap-3">
                        <Link href={`/admin/bookings/${p.booking.id}#payments`} className="font-mono font-semibold text-primary">
                          {p.booking.reference}
                        </Link>
                        <Link href={`/admin/bookings/${p.booking.id}/invoice`} className="text-primary">
                          Invoice
                        </Link>
                      </span>
                    )}
                  </div>
                </li>
              ))}
            </ul>
            <Pagination page={page} pageSize={PAGE_SIZE} total={ledger.count ?? rows.length} />
          </>
        )}
      </div>
    </div>
  );
}
