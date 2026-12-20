import Link from "next/link";
import { AlertCircle, CircleDollarSign, Clock, Gauge, Inbox, PiggyBank, Repeat, XCircle } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader, Panel, StatCard } from "@/components/admin/page-header";
import { BookingStatusBadge, DepositStatusBadge } from "@/components/shared/booking-status-badge";
import { EmptyState } from "@/components/shared/empty-state";
import { formatDateTime, formatINR, formatRelative } from "@/lib/format";
import { BOOKING_STATUS } from "@/lib/status";
import { rangeQuery, resolveRange } from "@/features/admin/reports/range";
import { RangeFilter } from "@/features/admin/reports/range-filter";
import { CsvLink, Meter, RevenueChart, SeasonalChart } from "@/features/admin/reports/charts";
import {
  bookingsCreatedIn, conversionReport, depositReport, outstandingReport, pendingReport, revenueReport, seasonalReport, utilisationReport, vehiclePopularity,
} from "@/features/admin/reports/queries";

export const metadata = { title: "Reports" };

const pct = (v: number) => `${(v * 100).toFixed(v > 0 && v < 0.1 ? 1 : 0)}%`;
const METHOD_LABEL: Record<string, string> = { upi: "UPI", cash: "Cash", bank_transfer: "Bank transfer", card: "Card", other: "Other" };

export default async function ReportsPage({ searchParams }: PageProps<"/admin/reports">) {
  await requireRole("admin", "/admin/reports");
  const range = resolveRange(await searchParams);
  const q = rangeQuery(range);
  const csv = (r: string) => `/api/admin/reports/${r}?${q}`;
  const sb = await createClient();

  const [revenue, bookings, utilisation, pending, outstanding, deposits, seasonal] = await Promise.all([
    revenueReport(sb, range),
    bookingsCreatedIn(sb, range),
    utilisationReport(sb, range),
    pendingReport(sb),
    outstandingReport(sb),
    depositReport(sb, range),
    seasonalReport(sb),
  ]);
  const conversion = conversionReport(bookings);
  const popular = await vehiclePopularity(sb, bookings);
  const outstandingTotal = outstanding.reduce((t, r) => t + r.balance, 0);

  return (
    <>
      <PageHeader title="Reports" description="Based only on verified payments and recorded bookings. Deposits are tracked separately and never counted as revenue." />
      <RangeFilter preset={range.preset} fromKey={range.fromKey} toKey={range.toKey} label={range.label} />

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Net revenue" value={formatINR(revenue.totals.net)} hint={`${revenue.totals.paymentCount} verified payments${revenue.totals.refunds ? ` · ${formatINR(revenue.totals.refunds)} refunded` : ""}`} icon={<CircleDollarSign />} tone="brand" />
        <StatCard label="Vehicle utilisation" value={pct(utilisation.overallPct)} hint={`${utilisation.unitCount} units · reserved or rented time`} icon={<Gauge />} />
        <StatCard label="Booking conversion" value={conversion.requests ? pct(conversion.conversionRate) : "—"} hint={`${conversion.converted} of ${conversion.requests} requests confirmed`} icon={<Repeat />} />
        <StatCard
          label="Cancellation rate"
          value={conversion.requests ? pct(conversion.cancellationRate) : "—"}
          hint={`${conversion.lost} cancelled, rejected, no-show or expired`}
          icon={<XCircle />}
          tone={conversion.cancellationRate > 0.3 ? "warning" : "default"}
        />
        <StatCard label="Pending enquiries" value={pending.requests.length + pending.enquiries.length} hint={`${pending.requests.length} booking requests · ${pending.enquiries.length} messages`} icon={<Inbox />} tone={pending.requests.length ? "warning" : "default"} href="#pending" />
        <StatCard label="Outstanding balances" value={formatINR(outstandingTotal)} hint={`${outstanding.length} active bookings`} icon={<AlertCircle />} tone={outstanding.length ? "warning" : "default"} href="#outstanding" />
        <StatCard label="Deposits held" value={formatINR(deposits.totals.held)} hint={`${deposits.totals.dueNowCount} due for refund (${formatINR(deposits.totals.dueNow)})`} icon={<PiggyBank />} href="#deposits" />
        <StatCard label="Awaiting verification" value={formatINR(revenue.totals.pendingVerification)} hint={`${revenue.totals.pendingVerificationCount} payments not yet verified — not counted`} icon={<Clock />} tone={revenue.totals.pendingVerificationCount ? "warning" : "default"} />
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Panel title="Revenue" description="Verified payments by payment date, minus processed refunds." className="xl:col-span-2" actions={<CsvLink href={csv("payments")} label="Payments CSV" />}>
          <RevenueChart data={{ daily: revenue.daily, weekly: revenue.weekly, monthly: revenue.monthly }} csvBase={csv("revenue")} />
        </Panel>
        <div className="space-y-4">
          <Panel title="Security deposits" description="Held for customers — not revenue.">
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between"><dt className="text-muted-foreground">Collected in period</dt><dd className="tabular font-medium">{formatINR(revenue.totals.depositsCollected)}</dd></div>
              <div className="flex justify-between"><dt className="text-muted-foreground">Refunded in period</dt><dd className="tabular font-medium">{formatINR(revenue.totals.depositsRefunded)}</dd></div>
              <div className="flex justify-between"><dt className="text-muted-foreground">Deductions in period</dt><dd className="tabular font-medium">{formatINR(deposits.totals.deductionsInRange)}</dd></div>
              <div className="flex justify-between border-t pt-2"><dt className="text-muted-foreground">Currently held</dt><dd className="tabular font-semibold">{formatINR(deposits.totals.held)}</dd></div>
            </dl>
          </Panel>
          <Panel title="Payment methods" description="Verified payments in the period.">
            {revenue.byMethod.length === 0 ? (
              <p className="text-sm text-muted-foreground">No verified payments in this period.</p>
            ) : (
              <div className="space-y-3">
                {revenue.byMethod.map((m) => (
                  <Meter key={m.method} label={`${METHOD_LABEL[m.method] ?? m.method} · ${m.count}`} value={formatINR(m.amount)} pct={revenue.totals.payments ? m.amount / revenue.totals.payments : 0} />
                ))}
              </div>
            )}
          </Panel>
        </div>

        <Panel title="Vehicle utilisation" description="Share of unit-hours reserved or rented (from the reservation ledger). Holds and maintenance are not counted." actions={<CsvLink href={csv("utilisation")} />}>
          {utilisation.rows.length === 0 ? (
            <p className="text-sm text-muted-foreground">No fleet units yet.</p>
          ) : (
            <div className="space-y-4">
              {utilisation.rows.map((r) => (
                <Meter key={r.vehicle_id} label={r.vehicle} value={pct(r.pct)} pct={r.pct} hint={`${r.units} unit${r.units === 1 ? "" : "s"} · ${Math.round(r.occupiedHours / 24)} of ${Math.round(r.availableHours / 24)} unit-days`} />
              ))}
            </div>
          )}
        </Panel>

        <Panel title="Most popular vehicles" description="Requests received in the period and how many were confirmed." className="xl:col-span-2" actions={<CsvLink href={csv("vehicles")} />}>
          {popular.length === 0 ? (
            <p className="text-sm text-muted-foreground">No booking requests in this period.</p>
          ) : (
            <>
              <table className="hidden w-full text-sm sm:table">
                <thead className="text-xs text-muted-foreground">
                  <tr className="border-b">
                    <th className="py-2 text-left font-medium">Vehicle</th>
                    <th className="py-2 text-right font-medium">Requests</th>
                    <th className="py-2 text-right font-medium">Confirmed</th>
                    <th className="py-2 text-right font-medium">Conversion</th>
                    <th className="py-2 text-right font-medium">Confirmed value</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {popular.map((r, i) => (
                    <tr key={r.vehicle_id}>
                      <td className="py-2"><span className="mr-2 text-xs text-muted-foreground tabular">{i + 1}</span>{r.vehicle}</td>
                      <td className="py-2 text-right tabular">{r.requests}</td>
                      <td className="py-2 text-right tabular">{r.confirmed}</td>
                      <td className="py-2 text-right tabular">{pct(r.conversionRate)}</td>
                      <td className="py-2 text-right font-medium tabular">{formatINR(r.revenue)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <ul className="space-y-2 sm:hidden">
                {popular.map((r, i) => (
                  <li key={r.vehicle_id} className="rounded-lg border p-3 text-sm">
                    <p className="font-medium"><span className="mr-1.5 text-xs text-muted-foreground">{i + 1}.</span>{r.vehicle}</p>
                    <p className="mt-1 text-xs text-muted-foreground">{r.requests} requests · {r.confirmed} confirmed ({pct(r.conversionRate)}) · {formatINR(r.revenue)}</p>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Panel>

        <Panel title="Booking conversion" description="Requests received in the period and where they are now." actions={<CsvLink href={csv("conversion")} />}>
          <div className="space-y-4">
            <Meter label="Requests received" value={conversion.requests} pct={conversion.requests ? 1 : 0} />
            <Meter label="Approved by admin" value={conversion.approved} pct={conversion.requests ? conversion.approved / conversion.requests : 0} />
            <Meter label="Confirmed (advance verified) or later" value={conversion.converted} pct={conversion.conversionRate} />
            <Meter label="Completed" value={conversion.completed} pct={conversion.requests ? conversion.completed / conversion.requests : 0} />
            <p className="text-xs text-muted-foreground">{conversion.stillOpen} still open (awaiting review, quotation or payment).</p>
            {conversion.bySource.length > 0 && (
              <div className="border-t pt-3">
                <p className="mb-2 text-xs font-medium text-muted-foreground">By source</p>
                <ul className="space-y-1 text-sm">
                  {conversion.bySource.map((s) => (
                    <li key={s.source} className="flex justify-between capitalize">
                      <span>{s.source.replace("_", " ")}</span>
                      <span className="tabular text-muted-foreground">{s.converted}/{s.requests}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </Panel>

        <Panel title="Cancellations" description="Share of requests that did not go ahead." actions={<CsvLink href={csv("cancellations")} />}>
          <p className="mb-4 font-display text-3xl font-semibold tabular">{conversion.requests ? pct(conversion.cancellationRate) : "—"}</p>
          <div className="space-y-3">
            {conversion.lostBreakdown.map((l) => (
              <Meter key={l.status} label={BOOKING_STATUS[l.status].label} value={l.count} pct={conversion.requests ? l.count / conversion.requests : 0} />
            ))}
          </div>
        </Panel>

        <Panel title="Seasonal demand" description="Booking requests by pickup month, last 12 months." actions={<CsvLink href={csv("seasonal")} />}>
          <SeasonalChart data={seasonal} />
        </Panel>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <section id="pending" className="scroll-mt-20">
          <Panel title="Pending enquiries" description="Right now — booking requests awaiting a decision and unanswered messages." actions={<CsvLink href={csv("pending")} />}>
            {pending.requests.length + pending.enquiries.length === 0 ? (
              <EmptyState icon={Inbox} title="All caught up" className="py-8" />
            ) : (
              <ul className="divide-y">
                {pending.requests.map((r) => (
                  <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                    <div className="min-w-0">
                      <Link href={`/admin/bookings/${r.id}`} className="font-medium hover:underline">{r.reference}</Link>
                      <span className="text-muted-foreground"> · {r.customer} · {r.vehicle}</span>
                      <p className="text-xs text-muted-foreground">Pickup {formatDateTime(r.pickup_at)} · received {formatRelative(r.created_at)}</p>
                    </div>
                    <BookingStatusBadge status={r.status} />
                  </li>
                ))}
                {pending.enquiries.map((e) => (
                  <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                    <div className="min-w-0">
                      <Link href="/admin/enquiries" className="font-medium hover:underline">{e.subject || "Enquiry"}</Link>
                      <span className="text-muted-foreground"> · {e.name}</span>
                      <p className="text-xs text-muted-foreground capitalize">{e.type} · received {formatRelative(e.created_at)}</p>
                    </div>
                    <span className="rounded-full bg-muted px-2 py-0.5 text-xs capitalize">{e.status.replace("_", " ")}</span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </section>

        <section id="outstanding" className="scroll-mt-20">
          <Panel title="Outstanding payments" description="Confirmed, active or returned bookings with an unpaid balance." actions={<CsvLink href={csv("outstanding")} />}>
            {outstanding.length === 0 ? (
              <EmptyState icon={CircleDollarSign} title="No outstanding balances" className="py-8" />
            ) : (
              <ul className="divide-y">
                {outstanding.map((r) => (
                  <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                    <div className="min-w-0">
                      <Link href={`/admin/bookings/${r.id}`} className="font-medium hover:underline">{r.reference}</Link>
                      <span className="text-muted-foreground"> · {r.customer}</span>
                      <p className="text-xs text-muted-foreground">{r.vehicle} · paid {formatINR(r.paid)} of {formatINR(r.total)}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <BookingStatusBadge status={r.status} />
                      <span className="font-semibold tabular">{formatINR(r.balance)}</span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </section>

        <section id="deposits" className="scroll-mt-20 xl:col-span-2">
          <Panel title="Deposit refunds" description={`Deposits still held now, and refunds made in ${range.label}.`} actions={<CsvLink href={csv("deposits")} />}>
            <div className="grid gap-6 lg:grid-cols-2">
              <div>
                <p className="mb-2 text-xs font-medium text-muted-foreground">Pending ({deposits.pending.length})</p>
                {deposits.pending.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No deposits held.</p>
                ) : (
                  <ul className="divide-y">
                    {deposits.pending.map((d) => (
                      <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                        <div className="min-w-0">
                          <Link href={`/admin/bookings/${d.booking_id}`} className="font-medium hover:underline">{d.reference}</Link>
                          <span className="text-muted-foreground"> · {d.customer}</span>
                          <p className="text-xs text-muted-foreground">Booking {BOOKING_STATUS[d.booking_status].label.toLowerCase()} · return {formatDateTime(d.return_at)}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <DepositStatusBadge status={d.status} />
                          <span className="font-medium tabular">{formatINR(d.collected - d.refund)}</span>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div>
                <p className="mb-2 text-xs font-medium text-muted-foreground">Refunded in period ({deposits.refunded.length} · {formatINR(deposits.totals.refundedInRange)})</p>
                {deposits.refunded.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No refunds in this period.</p>
                ) : (
                  <ul className="divide-y">
                    {deposits.refunded.map((d) => (
                      <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                        <div className="min-w-0">
                          <Link href={`/admin/bookings/${d.booking_id}`} className="font-medium hover:underline">{d.reference}</Link>
                          <span className="text-muted-foreground"> · {d.customer}</span>
                          <p className="text-xs text-muted-foreground">
                            {formatDateTime(d.refunded_at)}{d.deduction > 0 && ` · ${formatINR(d.deduction)} deducted`}
                          </p>
                        </div>
                        <span className="font-medium tabular">{formatINR(d.refund)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </Panel>
        </section>
      </div>
    </>
  );
}
