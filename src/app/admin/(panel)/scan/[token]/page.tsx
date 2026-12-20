import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, ArrowRight, CheckCircle2, CircleSlash, Clock, IdCard, ScanLine } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { BookingStatusBadge, PaymentStatusBadge } from "@/components/shared/booking-status-badge";
import { requireRole } from "@/lib/auth";
import { formatDateTime, formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";
import { nowMs } from "@/features/admin/ops/clock";
import { TelLink } from "@/features/admin/ops/components/display";
import { getPassCheckIn } from "@/features/admin/scan/queries";
import { PASS_TOKEN_RE, passVerdict, type VerdictTone } from "@/features/admin/scan/verdict";

export const metadata: Metadata = { title: "Pass check-in" };

const TONE: Record<VerdictTone, { box: string; icon: React.ComponentType<{ className?: string }> }> = {
  go: { box: "border-emerald-600/30 bg-emerald-50 text-emerald-950 dark:bg-emerald-950/40 dark:text-emerald-50", icon: CheckCircle2 },
  wait: { box: "border-gold/50 bg-gold/15 text-ink dark:text-sand", icon: Clock },
  stop: { box: "border-destructive/40 bg-destructive/10 text-destructive", icon: CircleSlash },
  done: { box: "border-border bg-muted text-foreground", icon: CheckCircle2 },
};

function ScanAgain() {
  return (
    <Link href="/admin/scan" className={cn(buttonVariants({ variant: "outline" }), "h-11")}>
      <ScanLine className="size-4" /> Scan another pass
    </Link>
  );
}

export default async function PassCheckInPage({ params }: PageProps<"/admin/scan/[token]">) {
  const { token } = await params;
  await requireRole("staff", `/admin/scan/${token}`);
  const b = PASS_TOKEN_RE.test(token) ? await getPassCheckIn(token) : null;

  if (!b) {
    return (
      <div className="mx-auto max-w-xl space-y-4">
        <div className="rounded-xl border border-destructive/40 bg-destructive/10 p-5 text-destructive">
          <div className="flex items-center gap-2 font-semibold">
            <AlertTriangle className="size-5" /> Pass not recognised
          </div>
          <p className="mt-2 text-sm">
            This QR code doesn&apos;t match any booking. Do not hand over a vehicle — ask for the booking reference and look it up.
          </p>
        </div>
        <ScanAgain />
      </div>
    );
  }

  const v = passVerdict(b.status, b.pickup_at, nowMs());
  const tone = TONE[v.tone];
  const Icon = tone.icon;
  const name = b.customer?.full_name ?? b.customer_snapshot?.full_name ?? "—";
  const phone = b.customer?.phone ?? b.customer_snapshot?.phone ?? null;
  const dep = Array.isArray(b.deposit) ? b.deposit[0] : b.deposit;
  const balance = Math.max(0, Number(b.total_amount) - Number(b.amount_paid));
  const depositDue = Math.max(0, Number(dep?.amount_required ?? b.deposit_amount) - Number(dep?.amount_collected ?? 0));
  const unit = b.unit ? [b.unit.nickname, b.unit.registration_number].filter(Boolean).join(" · ") : "Not assigned";
  const collect = v.tone === "go" || v.tone === "wait";

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className={cn("rounded-xl border p-5", tone.box)} role="status">
        <div className="flex items-center gap-2 text-lg font-semibold">
          <Icon className="size-6 shrink-0" /> {v.title}
        </div>
        <p className="mt-2 text-sm opacity-90">{v.detail}</p>
      </div>

      {b.customer?.is_blocked && (
        <div className="flex items-center gap-2 rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm font-medium text-destructive">
          <AlertTriangle className="size-4" /> This customer is blocked. Check with an admin before handing over.
        </div>
      )}

      <section className="rounded-xl border bg-card">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
          <span className="font-mono text-lg font-semibold tracking-wider">{b.reference}</span>
          <div className="flex gap-2">
            <BookingStatusBadge status={b.status} />
            <PaymentStatusBadge status={b.payment_status} />
          </div>
        </div>
        <dl className="grid gap-4 p-4 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs text-muted-foreground">Customer</dt>
            <dd className="text-base font-semibold">{name}</dd>
            <dd>
              <TelLink phone={phone} />
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Vehicle</dt>
            <dd className="text-base font-semibold">{b.vehicle?.name ?? "—"}</dd>
            <dd className="text-muted-foreground">{unit}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Pickup</dt>
            <dd className="font-medium">{formatDateTime(b.pickup_at)}</dd>
            <dd className="text-muted-foreground">{b.pickup_mode === "delivery" ? "Delivery to customer" : "At the shop"}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Return</dt>
            <dd className="font-medium">{formatDateTime(b.return_at)}</dd>
          </div>
        </dl>
        {collect && (
          <div className="grid grid-cols-2 gap-3 border-t p-4">
            <div className={cn("rounded-lg border p-3", balance > 0 && "border-gold/60 bg-gold/10")}>
              <p className="text-xs text-muted-foreground">Balance to collect</p>
              <p className="text-xl font-semibold tabular-nums">{formatINR(balance)}</p>
            </div>
            <div className={cn("rounded-lg border p-3", depositDue > 0 && "border-gold/60 bg-gold/10")}>
              <p className="text-xs text-muted-foreground">Deposit to collect</p>
              <p className="text-xl font-semibold tabular-nums">{formatINR(depositDue)}</p>
            </div>
          </div>
        )}
        {v.action?.anchor === "handover" && (
          <p className="flex items-start gap-2 border-t px-4 py-3 text-sm text-muted-foreground">
            <IdCard className="mt-0.5 size-4 shrink-0 text-primary" />
            <span>
              Check the original driving licence and photo ID match <b className="font-semibold text-foreground">{name}</b>.
            </span>
          </p>
        )}
      </section>

      <div className="flex flex-wrap gap-2">
        {v.action && (
          <Link
            href={`/admin/bookings/${b.id}#${v.action.anchor}`}
            className={cn(buttonVariants(), "h-11 px-5", v.tone === "stop" && "bg-destructive text-white hover:bg-destructive/90")}
          >
            {v.action.label} <ArrowRight className="size-4" />
          </Link>
        )}
        <Link href={`/admin/bookings/${b.id}`} className={cn(buttonVariants({ variant: "outline" }), "h-11")}>
          Open full booking
        </Link>
        <ScanAgain />
      </div>
    </div>
  );
}
