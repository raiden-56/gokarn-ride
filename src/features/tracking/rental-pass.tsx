"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { CalendarClock, Download, IdCard, Printer, QrCode, Store, Truck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { siteUrl } from "@/lib/env";
import { formatDateTime, formatINR } from "@/lib/format";
import type { LookupResult } from "@/features/booking/actions";

/** The admin check-in URL a rental pass QR code points to. */
/** Check-in link in the QR. Uses the address the pass is open on, so it works on any deployment. */
export function passScanUrl(token: string) {
  const origin = typeof window !== "undefined" ? window.location.origin : siteUrl;
  return `${origin}/admin/scan/${token}`;
}

/**
 * Rental pass shown to the customer once their booking is confirmed.
 * The QR only carries an opaque token: our team scans it and the check-in page reads
 * the live booking (status, balance, deposit), so the pass itself proves nothing on its own.
 */
export function RentalPass({ b, businessName }: { b: LookupResult & { pass_token: string }; businessName: string }) {
  const [qr, setQr] = useState<string | null>(null);
  const balance = Math.max(0, Number(b.total_amount) - Number(b.amount_paid));
  const deposit = Number(b.deposit_amount);

  useEffect(() => {
    let alive = true;
    QRCode.toDataURL(passScanUrl(b.pass_token), {
      errorCorrectionLevel: "M",
      margin: 1,
      width: 560,
      color: { dark: "#202A26", light: "#FFFFFF" },
    }).then((url) => alive && setQr(url));
    return () => {
      alive = false;
    };
  }, [b.pass_token]);

  return (
    <section aria-labelledby="pass-title" className="print-pass">
      <div className="mx-auto max-w-md overflow-hidden rounded-[1.75rem] border bg-card shadow-[0_30px_60px_-40px_rgb(32_42_38/0.5)]">
        {/* header strip */}
        <div className="flex items-center justify-between gap-3 bg-primary px-5 py-4 text-primary-foreground sm:px-6">
          <div>
            <p className="text-[11px] font-semibold tracking-[0.16em] text-gold uppercase">Rental pass</p>
            <h2 id="pass-title" className="font-display text-xl font-medium">{businessName}</h2>
          </div>
          <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-semibold">Confirmed</span>
        </div>

        {/* QR */}
        <div className="flex flex-col items-center px-5 pt-6 sm:px-6">
          <div className="flex size-56 items-center justify-center rounded-2xl border bg-white p-2.5 sm:size-60">
            {qr ? (
              // A data URL from the QR encoder; next/image adds nothing here.
              // eslint-disable-next-line @next/next/no-img-element
              <img src={qr} alt={`QR code for booking ${b.reference}`} className="size-full" />
            ) : (
              <QrCode className="size-10 animate-pulse text-muted-foreground" aria-hidden />
            )}
          </div>
          <p className="mt-3 text-center text-sm text-muted-foreground">Show this at pickup. Our team scans it to hand over your scooter.</p>
          <p className="mt-3 font-mono text-2xl font-semibold tracking-[0.12em]">{b.reference}</p>
        </div>

        {/* tear line */}
        <div className="relative my-5 border-t border-dashed" aria-hidden>
          <span className="absolute -top-3 -left-3 size-6 rounded-full border bg-background" />
          <span className="absolute -top-3 -right-3 size-6 rounded-full border bg-background" />
        </div>

        {/* details */}
        <dl className="grid grid-cols-2 gap-x-4 gap-y-4 px-5 text-sm sm:px-6">
          <div className="col-span-2">
            <dt className="text-xs text-muted-foreground">Name</dt>
            <dd className="font-medium">{b.customer_name || "—"}</dd>
          </div>
          <div className="col-span-2">
            <dt className="text-xs text-muted-foreground">Vehicle</dt>
            <dd className="font-medium">
              {b.vehicle.name}
              {b.unit_label ? <span className="text-muted-foreground"> · {b.unit_label}</span> : null}
            </dd>
          </div>
          <div>
            <dt className="flex items-center gap-1 text-xs text-muted-foreground">
              <CalendarClock className="size-3" aria-hidden /> Pickup
            </dt>
            <dd className="font-medium">{formatDateTime(b.pickup_at)}</dd>
            <dd className="flex items-center gap-1 text-xs text-muted-foreground">
              {b.pickup_mode === "delivery" ? <Truck className="size-3" aria-hidden /> : <Store className="size-3" aria-hidden />}
              {b.pickup_mode === "delivery" ? "Delivered to your stay" : "At our shop"}
            </dd>
          </div>
          <div>
            <dt className="flex items-center gap-1 text-xs text-muted-foreground">
              <CalendarClock className="size-3" aria-hidden /> Return
            </dt>
            <dd className="font-medium">{formatDateTime(b.return_at)}</dd>
            <dd className="text-xs text-muted-foreground">{b.return_mode === "delivery" ? "Collected from your stay" : "At our shop"}</dd>
          </div>
        </dl>

        {/* money at pickup */}
        <div className="mx-5 mt-5 grid grid-cols-3 divide-x rounded-2xl border bg-muted/40 text-center sm:mx-6">
          <div className="px-2 py-3">
            <p className="text-[11px] text-muted-foreground">Paid</p>
            <p className="font-semibold tabular">{formatINR(b.amount_paid)}</p>
          </div>
          <div className="px-2 py-3">
            <p className="text-[11px] text-muted-foreground">Balance at pickup</p>
            <p className="font-semibold tabular">{formatINR(balance)}</p>
          </div>
          <div className="px-2 py-3">
            <p className="text-[11px] text-muted-foreground">Refundable deposit</p>
            <p className="font-semibold tabular">{formatINR(deposit)}</p>
          </div>
        </div>

        <p className="mx-5 mt-4 flex items-start gap-2 text-xs text-muted-foreground sm:mx-6">
          <IdCard className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden />
          Bring your original driving licence and a photo ID in the same name.
        </p>

        <div className="no-print mt-5 flex flex-wrap gap-2 border-t bg-muted/30 px-5 py-3 sm:px-6">
          <Button
            variant="ghost"
            size="sm"
            className="rounded-full"
            disabled={!qr}
            onClick={() => {
              if (!qr) return;
              const a = document.createElement("a");
              a.href = qr;
              a.download = `${b.reference}-pass.png`;
              a.click();
            }}
          >
            <Download className="size-3.5" /> Save QR
          </Button>
          <Button variant="ghost" size="sm" className="rounded-full" onClick={() => window.print()}>
            <Printer className="size-3.5" /> Print or save as PDF
          </Button>
        </div>
      </div>
    </section>
  );
}
