import "server-only";

import type { createClient } from "@/lib/supabase/server";
import { BOOKING_STATUS, DEPOSIT_STATUS } from "@/lib/status";
import { localDateKey } from "@/lib/time";
import { toCsv } from "./csv";
import {
  bookingsCreatedIn, conversionReport, depositReport, outstandingReport, pendingReport, revenueReport, seasonalReport, utilisationReport, vehiclePopularity,
} from "./queries";
import type { Granularity, ReportRange } from "./range";

type DB = Awaited<ReturnType<typeof createClient>>;

export const REPORT_KEYS = ["revenue", "payments", "utilisation", "vehicles", "conversion", "cancellations", "pending", "outstanding", "deposits", "seasonal"] as const;
export type ReportKey = (typeof REPORT_KEYS)[number];

const ist = (iso: string | null | undefined) => {
  if (!iso) return "";
  const d = new Date(iso);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
    .format(d)
    .replace(",", "");
};
const pct = (v: number) => Math.round(v * 1000) / 10;

export async function buildReportCsv(sb: DB, report: ReportKey, range: ReportRange, granularity: Granularity = "daily"): Promise<{ csv: string; filename: string }> {
  const suffix = range.fromKey === range.toKey ? range.fromKey : `${range.fromKey}_to_${range.toKey}`;
  const file = (name: string, withRange = true) => `gokarna-ride-${name}${withRange ? `-${suffix}` : `-${localDateKey(new Date())}`}.csv`;

  switch (report) {
    case "revenue": {
      const r = await revenueReport(sb, range);
      const rows = r[granularity];
      return {
        filename: file(`revenue-${granularity}`),
        csv: toCsv(
          ["Period", "Verified payments (INR)", "Refunds (INR)", "Net revenue (INR)", "Deposits collected (INR)", "Deposits refunded (INR)"],
          [
            ...rows.map((b) => [b.key, b.payments, b.refunds, b.net, b.depositsCollected, b.depositsRefunded]),
            ["Total", r.totals.payments, r.totals.refunds, r.totals.net, r.totals.depositsCollected, r.totals.depositsRefunded],
          ],
        ),
      };
    }
    case "payments": {
      const r = await revenueReport(sb, range);
      return {
        filename: file("payments"),
        csv: toCsv(
          ["Date (IST)", "Type", "Booking", "Kind / reason", "Method", "Transaction ref", "Amount (INR)"],
          [
            ...r.payments.map((p) => [ist(p.paid_at), "Payment (verified)", p.reference, p.kind, p.method, p.transaction_ref ?? "", p.amount]),
            ...r.refunds.map((x) => [ist(x.processed_at), "Refund", x.reference, x.reason, x.method, "", -x.amount]),
          ],
        ),
      };
    }
    case "utilisation": {
      const u = await utilisationReport(sb, range);
      return {
        filename: file("utilisation"),
        csv: toCsv(
          ["Vehicle", "Units", "Occupied hours", "Available hours", "Utilisation %"],
          [...u.rows.map((r) => [r.vehicle, r.units, r.occupiedHours, r.availableHours, pct(r.pct)]), ["All vehicles", u.unitCount, u.occupiedHours, u.availableHours, pct(u.overallPct)]],
        ),
      };
    }
    case "vehicles": {
      const rows = await vehiclePopularity(sb, await bookingsCreatedIn(sb, range));
      return {
        filename: file("popular-vehicles"),
        csv: toCsv(
          ["Vehicle", "Booking requests", "Confirmed bookings", "Conversion %", "Confirmed booking value (INR)"],
          rows.map((r) => [r.vehicle, r.requests, r.confirmed, pct(r.conversionRate), r.revenue]),
        ),
      };
    }
    case "conversion":
    case "cancellations": {
      const bookings = await bookingsCreatedIn(sb, range);
      const c = conversionReport(bookings);
      if (report === "conversion") {
        return {
          filename: file("conversion"),
          csv: toCsv(
            ["Metric", "Value"],
            [
              ["Requests received", c.requests],
              ["Approved", c.approved],
              ["Confirmed or later", c.converted],
              ["Completed", c.completed],
              ["Still open", c.stillOpen],
              ["Lost (cancelled / rejected / no-show / expired)", c.lost],
              ["Conversion %", pct(c.conversionRate)],
              ...c.bySource.map((s) => [`Source: ${s.source} (requests / confirmed)`, `${s.requests} / ${s.converted}`]),
            ],
          ),
        };
      }
      const lost = bookings.filter((b) => ["cancelled", "rejected", "no_show", "expired"].includes(b.status));
      return {
        filename: file("cancellations"),
        csv: toCsv(
          ["Booking", "Status", "Requested (IST)", "Pickup (IST)", "Quoted total (INR)", "Paid (INR)"],
          [
            ...lost.map((b) => [b.reference, BOOKING_STATUS[b.status].label, ist(b.created_at), ist(b.pickup_at), Number(b.total_amount), Number(b.amount_paid)]),
            [],
            ["Cancellation rate %", pct(c.cancellationRate)],
          ],
        ),
      };
    }
    case "pending": {
      const p = await pendingReport(sb);
      return {
        filename: file("pending-enquiries", false),
        csv: toCsv(
          ["Type", "Reference / subject", "Status", "Customer", "Phone", "Vehicle", "Pickup (IST)", "Received (IST)"],
          [
            ...p.requests.map((r) => ["Booking request", r.reference, BOOKING_STATUS[r.status].label, r.customer, r.phone, r.vehicle, ist(r.pickup_at), ist(r.created_at)]),
            ...p.enquiries.map((e) => [`Enquiry (${e.type})`, e.subject, e.status, e.name, e.phone, "", "", ist(e.created_at)]),
          ],
        ),
      };
    }
    case "outstanding": {
      const rows = await outstandingReport(sb);
      return {
        filename: file("outstanding-payments", false),
        csv: toCsv(
          ["Booking", "Status", "Customer", "Phone", "Vehicle", "Pickup (IST)", "Return (IST)", "Total (INR)", "Paid (INR)", "Balance (INR)"],
          rows.map((r) => [r.reference, BOOKING_STATUS[r.status].label, r.customer, r.phone, r.vehicle, ist(r.pickup_at), ist(r.return_at), r.total, r.paid, r.balance]),
        ),
      };
    }
    case "deposits": {
      const d = await depositReport(sb, range);
      return {
        filename: file("deposits"),
        csv: toCsv(
          ["Section", "Booking", "Customer", "Deposit status", "Collected (INR)", "Deduction (INR)", "Refunded (INR)", "Collected at (IST)", "Refunded at (IST)", "Return (IST)"],
          [
            ...d.pending.map((r) => ["Held / refund pending", r.reference, r.customer, DEPOSIT_STATUS[r.status].label, r.collected, r.deduction, r.refund, ist(r.collected_at), "", ist(r.return_at)]),
            ...d.refunded.map((r) => ["Refunded in period", r.reference, r.customer, DEPOSIT_STATUS[r.status].label, r.collected, r.deduction, r.refund, ist(r.collected_at), ist(r.refunded_at), ist(r.return_at)]),
          ],
        ),
      };
    }
    case "seasonal": {
      const rows = await seasonalReport(sb);
      return {
        filename: file("seasonal-demand", false),
        csv: toCsv(["Pickup month", "Booking requests", "Confirmed or later", "Lost"], rows.map((r) => [r.month, r.requests, r.confirmed, r.lost])),
      };
    }
  }
}
