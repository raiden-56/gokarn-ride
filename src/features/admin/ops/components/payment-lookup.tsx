"use client";

import { useState, useTransition } from "react";
import { IndianRupee, Loader2, Search } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { formatINR, formatPhone } from "@/lib/format";
import { BOOKING_STATUS } from "@/lib/status";
import type { BookingStatus } from "@/types/db";
import { findBookingsForPayment, type BookingLookup } from "../actions";
import { RecordPaymentDialog } from "./payment-tools";

/** Search a booking by reference / name / phone, then record a payment against it. */
export function RecordPaymentLookup({ canVerify }: { canVerify: boolean }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [results, setResults] = useState<BookingLookup[] | null>(null);
  const [picked, setPicked] = useState<BookingLookup | null>(null);
  const [pending, start] = useTransition();

  function search(e: React.FormEvent) {
    e.preventDefault();
    start(async () => {
      const res = await findBookingsForPayment(q);
      if (res.ok) setResults(res.data);
      else toast.error(res.error);
    });
  }

  const awaitingAdvance = picked && ["new_request", "pending_confirmation", "quotation_sent", "awaiting_payment"].includes(picked.status);
  return (
    <>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger render={<Button />}>
          <IndianRupee /> Record payment
        </DialogTrigger>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display text-lg">Record a payment</DialogTitle>
            <DialogDescription>Find the booking by reference, customer name or phone number.</DialogDescription>
          </DialogHeader>
          <form onSubmit={search} className="flex gap-2">
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="GK2612-AB3CD, name or phone" autoFocus />
            <Button type="submit" variant="outline" disabled={pending || q.trim().length < 2}>
              {pending ? <Loader2 className="size-4 animate-spin" /> : <Search />}
              <span className="sr-only sm:not-sr-only">Find</span>
            </Button>
          </form>
          {results && results.length === 0 && <p className="text-sm text-muted-foreground">No matching bookings.</p>}
          {results && results.length > 0 && (
            <ul className="max-h-72 divide-y overflow-y-auto rounded-lg border">
              {results.map((b) => (
                <li key={b.id}>
                  <button
                    type="button"
                    className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-muted"
                    onClick={() => {
                      setPicked(b);
                      setOpen(false);
                    }}
                  >
                    <span className="min-w-0">
                      <span className="block font-mono text-xs font-semibold text-primary">{b.reference}</span>
                      <span className="block truncate">{b.customer_name}</span>
                      <span className="block text-xs text-muted-foreground">
                        {formatPhone(b.phone)} · {BOOKING_STATUS[b.status as BookingStatus]?.label ?? b.status}
                      </span>
                    </span>
                    <span className="shrink-0 text-right text-xs">
                      <span className="block tabular font-medium">{formatINR(b.total_amount)}</span>
                      <span className="block text-muted-foreground">due {formatINR(Math.max(0, b.total_amount - b.amount_paid))}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </DialogContent>
      </Dialog>
      {picked && (
        <RecordPaymentDialog
          key={picked.id}
          bookingId={picked.id}
          reference={picked.reference}
          canVerify={canVerify}
          defaultKind={awaitingAdvance ? "advance" : "balance"}
          defaultAmount={awaitingAdvance ? Math.max(0, picked.advance_required - picked.amount_paid) : Math.max(0, picked.total_amount - picked.amount_paid)}
          open={!!picked}
          onOpenChange={(o) => !o && setPicked(null)}
          hideTrigger
        />
      )}
    </>
  );
}
