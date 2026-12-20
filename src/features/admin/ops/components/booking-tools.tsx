"use client";

// Booking workflow dialogs. Every mutation goes through booking-actions.ts.

import { useEffect, useId, useState, useTransition } from "react";
import { CheckCircle2, Clock, Loader2, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  addBookingNote,
  adjustQuote,
  approveBooking,
  assignStaff,
  cancelBooking,
  completeBooking,
  confirmBooking,
  extendBooking,
  extendHold,
  logCall,
  markBookingStatus,
  proposeAlternative,
  releaseHold,
  requoteBooking,
} from "@/features/admin/booking-actions";
import { formatDateTime, formatINR, formatRelative } from "@/lib/format";
import { addDaysToKey } from "@/lib/time";
import { cn } from "@/lib/utils";
import type { BookingStatus, PickupMode } from "@/types/db";
import { listAvailableUnits } from "../actions";
import { hoursFromNowIso } from "../clock";
import type { StaffOption, UnitOption } from "../types";
import { ActionDialog, Field, OpsSelect, ReasonDialog, isoToLocalInput, useRunAction } from "./kit";

// ------------------------------------------------------------------ approve

export function ApproveDialog({
  bookingId,
  vehicleId,
  pickupAt,
  returnAt,
  initialUnits,
  holdHours,
  triggerLabel = "Approve & hold",
  triggerSize = "sm",
  triggerClassName,
}: {
  bookingId: string;
  vehicleId: string;
  pickupAt: string;
  returnAt: string;
  initialUnits: UnitOption[];
  holdHours: number;
  triggerLabel?: string;
  triggerSize?: "sm" | "default" | "lg";
  triggerClassName?: string;
}) {
  const [open, setOpen] = useState(false);
  const [units, setUnits] = useState(initialUnits);
  const [unitId, setUnitId] = useState("auto");
  const [note, setNote] = useState("");
  const [checking, startCheck] = useTransition();
  const { pending, run } = useRunAction();

  function recheck() {
    startCheck(async () => {
      const res = await listAvailableUnits(vehicleId, pickupAt, returnAt, bookingId);
      if (res.ok) {
        setUnits(res.data);
        if (unitId !== "auto" && !res.data.some((u) => u.id === unitId)) setUnitId("auto");
      } else toast.error(res.error);
    });
  }
  useEffect(() => {
    if (open) recheck();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const until = hoursFromNowIso(holdHours);
  return (
    <ActionDialog
      open={open}
      onOpenChange={setOpen}
      trigger={
        <>
          <CheckCircle2 /> {triggerLabel}
        </>
      }
      triggerVariant="default"
      triggerSize={triggerSize === "lg" ? "lg" : triggerSize}
      triggerClassName={triggerClassName}
      title="Approve request"
      description={`A free unit is held for ${holdHours} h (until about ${formatDateTime(until)}) while the customer pays the advance. If the advance isn't verified in time, the hold lapses automatically.`}
      confirmLabel="Approve and hold vehicle"
      pending={pending}
      confirmDisabled={units.length === 0 || checking}
      onConfirm={() =>
        run(() => approveBooking(bookingId, unitId === "auto" ? null : unitId, note), {
          onSuccess: (d) => {
            setOpen(false);
            toast.message(`Held until ${formatDateTime(d.hold_expires_at)}`);
          },
        })
      }
    >
      <div className={cn("flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-sm", units.length === 0 ? "border-destructive/40 bg-destructive/5 text-destructive" : "bg-primary/5")}>
        <span>{checking ? "Checking live availability…" : units.length === 0 ? "No unit is free for these dates." : `${units.length} unit${units.length === 1 ? "" : "s"} free for these dates`}</span>
        <Button type="button" variant="ghost" size="xs" onClick={recheck} disabled={checking}>
          <RefreshCw className={cn(checking && "animate-spin")} /> Recheck
        </Button>
      </div>
      <Field label="Vehicle unit">
        <OpsSelect
          value={unitId}
          onValueChange={setUnitId}
          options={[{ value: "auto", label: "Pick automatically (lowest odometer)" }, ...units.map((u) => ({ value: u.id, label: `${u.registration_number}${u.nickname ? ` · ${u.nickname}` : ""}${u.color ? ` · ${u.color}` : ""}` }))]}
        />
      </Field>
      <Field label="Note (optional)">
        <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Confirmed on call" />
      </Field>
    </ActionDialog>
  );
}

// ------------------------------------------------------------------ status marks

export function MarkStatusButtons({ bookingId, status }: { bookingId: string; status: BookingStatus }) {
  const { pending, run } = useRunAction();
  return (
    <>
      {status === "new_request" && (
        <Button variant="outline" size="sm" disabled={pending} onClick={() => run(() => markBookingStatus(bookingId, "pending_confirmation", "Under review"))}>
          Mark under review
        </Button>
      )}
      {(status === "new_request" || status === "pending_confirmation") && (
        <Button variant="outline" size="sm" disabled={pending} onClick={() => run(() => markBookingStatus(bookingId, "quotation_sent", "Quotation shared with customer"))}>
          Mark as quotation sent
        </Button>
      )}
      {status === "quotation_sent" && (
        <Button variant="outline" size="sm" disabled={pending} onClick={() => run(() => markBookingStatus(bookingId, "pending_confirmation", "Back to review"))}>
          Back to pending
        </Button>
      )}
    </>
  );
}

export function RejectDialog({ bookingId, size = "sm" }: { bookingId: string; size?: "sm" | "default" }) {
  return (
    <ReasonDialog
      trigger="Reject"
      triggerVariant="destructive"
      triggerSize={size}
      title="Reject this request"
      description="The request is closed and the customer can be told why. This cannot be undone."
      confirmLabel="Reject request"
      placeholder="e.g. No scooters free on these dates"
      onSubmit={(r) => cancelBooking(bookingId, "rejected", r)}
    />
  );
}

export function CancelDialog({ bookingId, status }: { bookingId: string; status: "cancelled" | "no_show" }) {
  return (
    <ReasonDialog
      trigger={status === "no_show" ? "Mark no-show" : "Cancel booking"}
      triggerVariant="destructive"
      title={status === "no_show" ? "Mark as no-show" : "Cancel booking"}
      description="Any vehicle hold or reservation is released immediately. Refund any payments separately. This cannot be undone."
      confirmLabel={status === "no_show" ? "Mark no-show" : "Cancel booking"}
      onSubmit={(r) => cancelBooking(bookingId, status, r)}
    />
  );
}

// ------------------------------------------------------------------ quotation

export function AdjustQuoteDialog({ bookingId, currentTotal, size = "sm" }: { bookingId: string; currentTotal: number; size?: "sm" | "default" }) {
  const [open, setOpen] = useState(false);
  const [direction, setDirection] = useState<"discount" | "surcharge">("discount");
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [result, setResult] = useState<{ previous_total: number; new_total: number } | null>(null);
  const { pending, run } = useRunAction();
  const value = Number(amount) || 0;
  const signed = direction === "discount" ? -value : value;
  const preview = Math.max(0, currentTotal + signed);
  return (
    <ActionDialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) setResult(null);
      }}
      trigger="Adjust quotation"
      triggerSize={size}
      title="Adjust quotation"
      description="Adds a manual discount or surcharge line. The previous and new totals are recorded with your reason."
      confirmLabel="Save adjustment"
      pending={pending}
      confirmDisabled={value <= 0 || reason.trim().length < 3}
      onConfirm={() =>
        run(() => adjustQuote(bookingId, signed, reason.trim()), {
          success: (d) => `Quotation updated: ${formatINR(d.previous_total)} → ${formatINR(d.new_total)}`,
          onSuccess: (d) => {
            setResult(d);
            setAmount("");
            setReason("");
          },
        })
      }
    >
      <div className="grid grid-cols-2 gap-2">
        {(["discount", "surcharge"] as const).map((d) => (
          <button
            key={d}
            type="button"
            onClick={() => setDirection(d)}
            className={cn("rounded-lg border px-3 py-2 text-sm font-medium transition-colors", direction === d ? "border-primary bg-primary/10 text-primary" : "hover:bg-muted")}
          >
            {d === "discount" ? "− Discount" : "+ Surcharge"}
          </button>
        ))}
      </div>
      <Field label="Amount (₹)">
        <Input type="number" inputMode="decimal" min={1} step="1" value={amount} onChange={(e) => setAmount(e.target.value)} required />
      </Field>
      <Field label="Reason (required)">
        <Textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Repeat customer, 3-day loyalty discount" />
      </Field>
      <div className="grid grid-cols-2 gap-2 text-sm">
        <div className="rounded-lg border px-3 py-2">
          <p className="text-xs text-muted-foreground">Current total</p>
          <p className="tabular font-semibold">{formatINR(result ? result.previous_total : currentTotal)}</p>
        </div>
        <div className="rounded-lg border border-primary/30 bg-primary/5 px-3 py-2">
          <p className="text-xs text-muted-foreground">{result ? "New total (saved)" : "New total (preview)"}</p>
          <p className="tabular font-semibold">{formatINR(result ? result.new_total : preview)}</p>
        </div>
      </div>
    </ActionDialog>
  );
}

export interface RequoteBooking {
  id: string;
  vehicle_id: string;
  pickup_at: string;
  return_at: string;
  pickup_mode: PickupMode;
  return_mode: PickupMode;
  pickup_zone_id: string | null;
  return_zone_id: string | null;
  extras: { extra_id: string; quantity: number }[];
  coupon_code: string | null;
  riders: number;
}

export function RequoteDialog({
  booking,
  vehicles,
  zones,
  extras,
  size = "sm",
}: {
  booking: RequoteBooking;
  vehicles: { id: string; name: string }[];
  zones: { id: string; name: string }[];
  extras: { id: string; name: string; max_quantity: number }[];
  size?: "sm" | "default";
}) {
  const p = isoToLocalInput(booking.pickup_at);
  const r = isoToLocalInput(booking.return_at);
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({
    vehicleId: booking.vehicle_id,
    pickupDate: p.slice(0, 10),
    pickupTime: p.slice(11, 16),
    returnDate: r.slice(0, 10),
    returnTime: r.slice(11, 16),
    pickupMode: booking.pickup_mode,
    returnMode: booking.return_mode,
    pickupZoneId: booking.pickup_zone_id ?? "",
    returnZoneId: booking.return_zone_id ?? "",
    riders: booking.riders,
    reason: "",
  });
  const [qty, setQty] = useState<Record<string, number>>(Object.fromEntries((booking.extras ?? []).map((e) => [e.extra_id, e.quantity])));
  const { pending, run } = useRunAction();
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));
  const zoneOptions = zones.map((z) => ({ value: z.id, label: z.name }));
  const modeOptions = [
    { value: "shop", label: "At the shop" },
    { value: "delivery", label: "Delivery / collection" },
  ];
  return (
    <ActionDialog
      open={open}
      onOpenChange={setOpen}
      wide
      trigger="Edit & re-quote"
      triggerSize={size}
      title="Edit request and re-quote"
      description="The live pricing engine re-prices the booking. The old total, new total and reason are recorded."
      confirmLabel="Re-quote"
      pending={pending}
      confirmDisabled={f.reason.trim().length < 3}
      onConfirm={() =>
        run(
          () =>
            requoteBooking(booking.id, {
              vehicleId: f.vehicleId,
              pickupDate: f.pickupDate,
              pickupTime: f.pickupTime,
              returnDate: f.returnDate,
              returnTime: f.returnTime,
              pickupMode: f.pickupMode,
              returnMode: f.returnMode,
              pickupZoneId: f.pickupMode === "delivery" ? f.pickupZoneId || null : null,
              returnZoneId: f.returnMode === "delivery" ? f.returnZoneId || null : null,
              extras: Object.entries(qty).filter(([, q]) => q > 0).map(([extraId, quantity]) => ({ extraId, quantity })),
              couponCode: booking.coupon_code,
              riders: f.riders,
              reason: f.reason.trim(),
            }),
          { success: (d) => `Re-quoted: ${formatINR(d.previous_total)} → ${formatINR(d.new_total)}`, onSuccess: () => setOpen(false) },
        )
      }
    >
      <Field label="Vehicle">
        <OpsSelect value={f.vehicleId} onValueChange={(v) => set("vehicleId", v)} options={vehicles.map((v) => ({ value: v.id, label: v.name }))} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Pickup date">
          <Input type="date" value={f.pickupDate} onChange={(e) => set("pickupDate", e.target.value)} required />
        </Field>
        <Field label="Pickup time">
          <Input type="time" value={f.pickupTime} onChange={(e) => set("pickupTime", e.target.value)} required />
        </Field>
        <Field label="Return date">
          <Input type="date" value={f.returnDate} onChange={(e) => set("returnDate", e.target.value)} required />
        </Field>
        <Field label="Return time">
          <Input type="time" value={f.returnTime} onChange={(e) => set("returnTime", e.target.value)} required />
        </Field>
        <Field label="Pickup">
          <OpsSelect value={f.pickupMode} onValueChange={(v) => set("pickupMode", v as PickupMode)} options={modeOptions} />
        </Field>
        <Field label="Return">
          <OpsSelect value={f.returnMode} onValueChange={(v) => set("returnMode", v as PickupMode)} options={modeOptions} />
        </Field>
        {f.pickupMode === "delivery" && (
          <Field label="Delivery zone">
            <OpsSelect value={f.pickupZoneId} onValueChange={(v) => set("pickupZoneId", v)} options={zoneOptions} placeholder="Choose zone" />
          </Field>
        )}
        {f.returnMode === "delivery" && (
          <Field label="Collection zone">
            <OpsSelect value={f.returnZoneId} onValueChange={(v) => set("returnZoneId", v)} options={zoneOptions} placeholder="Choose zone" />
          </Field>
        )}
        <Field label="Riders">
          <OpsSelect value={String(f.riders)} onValueChange={(v) => set("riders", Number(v))} options={["1", "2", "3"].map((n) => ({ value: n, label: n }))} />
        </Field>
      </div>
      {extras.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-medium text-foreground/80">Extras</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {extras.map((e) => (
              <label key={e.id} className="flex items-center justify-between gap-2 rounded-lg border px-3 py-1.5 text-sm">
                <span className="truncate">{e.name}</span>
                <Input
                  type="number"
                  min={0}
                  max={e.max_quantity}
                  value={qty[e.id] ?? 0}
                  onChange={(ev) => setQty((q) => ({ ...q, [e.id]: Math.max(0, Math.min(e.max_quantity, Number(ev.target.value) || 0)) }))}
                  className="h-7 w-16 text-right"
                />
              </label>
            ))}
          </div>
        </div>
      )}
      <Field label="Reason for the change (required)">
        <Textarea rows={2} value={f.reason} onChange={(e) => set("reason", e.target.value)} placeholder="e.g. Customer asked to start a day later" />
      </Field>
    </ActionDialog>
  );
}

export function ProposeAlternativeDialog({
  bookingId,
  vehicleId,
  pickupAt,
  returnAt,
  vehicles,
  size = "sm",
}: {
  bookingId: string;
  vehicleId: string;
  pickupAt: string;
  returnAt: string;
  vehicles: { id: string; name: string }[];
  size?: "sm" | "default";
}) {
  const p = isoToLocalInput(pickupAt);
  const r = isoToLocalInput(returnAt);
  const [open, setOpen] = useState(false);
  const [changeDates, setChangeDates] = useState(false);
  const [f, setF] = useState({ vehicleId: "", pickupDate: p.slice(0, 10), pickupTime: p.slice(11, 16), returnDate: r.slice(0, 10), returnTime: r.slice(11, 16), message: "" });
  const [units, setUnits] = useState<number | null>(null);
  const [checking, startCheck] = useTransition();
  const { pending, run } = useRunAction();
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));

  useEffect(() => {
    if (!open) return;
    const vid = f.vehicleId || vehicleId;
    const start = changeDates ? `${f.pickupDate}T${f.pickupTime}:00+05:30` : pickupAt;
    const end = changeDates ? `${f.returnDate}T${f.returnTime}:00+05:30` : returnAt;
    if (!f.vehicleId && !changeDates) return;
    startCheck(async () => {
      const res = await listAvailableUnits(vid, new Date(start).toISOString(), new Date(end).toISOString(), bookingId);
      setUnits(res.ok ? res.data.length : null);
    });
  }, [open, f.vehicleId, changeDates, f.pickupDate, f.pickupTime, f.returnDate, f.returnTime, vehicleId, pickupAt, returnAt, bookingId]);

  return (
    <ActionDialog
      open={open}
      onOpenChange={setOpen}
      trigger="Propose alternative"
      triggerSize={size}
      title="Propose an alternative"
      description="Suggest other dates or another available vehicle. The request moves to “Quotation sent”; send the message on WhatsApp afterwards."
      confirmLabel="Save proposal"
      pending={pending}
      confirmDisabled={f.message.trim().length < 3 || (!f.vehicleId && !changeDates)}
      onConfirm={() =>
        run(
          () =>
            proposeAlternative(bookingId, {
              vehicleId: f.vehicleId || null,
              pickupDate: changeDates ? f.pickupDate : null,
              pickupTime: changeDates ? f.pickupTime : null,
              returnDate: changeDates ? f.returnDate : null,
              returnTime: changeDates ? f.returnTime : null,
              message: f.message.trim(),
            }),
          { onSuccess: () => setOpen(false) },
        )
      }
    >
      <Field label="Another vehicle (optional)">
        <OpsSelect
          value={f.vehicleId}
          onValueChange={(v) => set("vehicleId", v === "same" ? "" : v)}
          options={[{ value: "same", label: "Same vehicle" }, ...vehicles.filter((v) => v.id !== vehicleId).map((v) => ({ value: v.id, label: v.name }))]}
          placeholder="Same vehicle"
        />
      </Field>
      <label className="flex items-center gap-2 text-sm">
        <Checkbox checked={changeDates} onCheckedChange={(c) => setChangeDates(c === true)} /> Suggest different dates
      </label>
      {changeDates && (
        <div className="grid grid-cols-2 gap-3">
          <Field label="Pickup date">
            <Input type="date" value={f.pickupDate} onChange={(e) => set("pickupDate", e.target.value)} />
          </Field>
          <Field label="Pickup time">
            <Input type="time" value={f.pickupTime} onChange={(e) => set("pickupTime", e.target.value)} />
          </Field>
          <Field label="Return date">
            <Input type="date" value={f.returnDate} onChange={(e) => set("returnDate", e.target.value)} />
          </Field>
          <Field label="Return time">
            <Input type="time" value={f.returnTime} onChange={(e) => set("returnTime", e.target.value)} />
          </Field>
        </div>
      )}
      {(f.vehicleId || changeDates) && (
        <p className={cn("rounded-lg border px-3 py-2 text-xs", units === 0 ? "border-destructive/40 text-destructive" : "text-muted-foreground")}>
          {checking || units === null ? "Checking availability…" : units === 0 ? "Not available for this proposal either." : `${units} unit${units === 1 ? "" : "s"} free for this proposal.`}
        </p>
      )}
      <Field label="Message for the customer">
        <Textarea rows={3} value={f.message} onChange={(e) => set("message", e.target.value)} placeholder="e.g. Activa is booked on those dates — a Jupiter is free at the same price." />
      </Field>
    </ActionDialog>
  );
}

// ------------------------------------------------------------------ hold / confirm / extend / complete

export function HoldControls({ bookingId, holdExpiresAt }: { bookingId: string; holdExpiresAt: string | null }) {
  const [hours, setHours] = useState("12");
  const [open, setOpen] = useState(false);
  const { pending, run } = useRunAction();
  return (
    <div className="flex flex-wrap items-center gap-2">
      {holdExpiresAt && (
        <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
          <Clock className="size-3.5" /> Hold expires {formatRelative(holdExpiresAt)} ({formatDateTime(holdExpiresAt)})
        </span>
      )}
      <ActionDialog
        open={open}
        onOpenChange={setOpen}
        trigger="Extend hold"
        title="Extend the vehicle hold"
        description="Gives the customer more time to pay the advance."
        confirmLabel="Extend hold"
        pending={pending}
        onConfirm={() => run(() => extendHold(bookingId, Number(hours)), { success: (d) => `Hold extended until ${formatDateTime(d)}`, onSuccess: () => setOpen(false) })}
      >
        <Field label="Extend by">
          <OpsSelect value={hours} onValueChange={setHours} options={[2, 6, 12, 24, 48].map((h) => ({ value: String(h), label: `${h} hours` }))} />
        </Field>
      </ActionDialog>
      <ReasonDialog
        trigger="Release hold"
        title="Release the vehicle hold"
        description="The unit becomes free again and the request goes back to pending confirmation."
        confirmLabel="Release hold"
        optional
        placeholder="Optional note"
        onSubmit={(n) => releaseHold(bookingId, n)}
      />
    </div>
  );
}

export function ConfirmBookingDialog({ bookingId, paid, advance, size = "sm" }: { bookingId: string; paid: number; advance: number; size?: "sm" | "default" }) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [override, setOverride] = useState(false);
  const { pending, run } = useRunAction();
  const covered = paid >= advance;
  return (
    <ActionDialog
      open={open}
      onOpenChange={setOpen}
      trigger={
        <>
          <CheckCircle2 /> Confirm booking
        </>
      }
      triggerVariant={covered ? "default" : "outline"}
      triggerSize={size}
      title="Confirm booking"
      description={covered ? `Verified payments (${formatINR(paid)}) cover the advance (${formatINR(advance)}). The hold becomes a confirmed reservation.` : `Verified payments (${formatINR(paid)}) are below the advance (${formatINR(advance)}).`}
      confirmLabel={override ? "Confirm without advance" : "Confirm booking"}
      pending={pending}
      confirmDisabled={!covered && (!override || note.trim().length < 3)}
      onConfirm={() => run(() => confirmBooking(bookingId, note.trim(), !covered && override), { onSuccess: () => setOpen(false) })}
    >
      {!covered && (
        <label className="flex items-start gap-2 rounded-lg border border-amber-300/60 bg-amber-50/60 p-3 text-sm dark:bg-amber-950/20">
          <Checkbox checked={override} onCheckedChange={(c) => setOverride(c === true)} className="mt-0.5" />
          <span>Confirm without the verified advance (admin override). A reason is required and is recorded.</span>
        </label>
      )}
      <Field label={!covered && override ? "Reason (required)" : "Note (optional)"}>
        <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
    </ActionDialog>
  );
}

export function ExtendRentalDialog({ bookingId, returnAt }: { bookingId: string; returnAt: string }) {
  const cur = isoToLocalInput(returnAt);
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState(addDaysToKey(cur.slice(0, 10), 1));
  const [time, setTime] = useState(cur.slice(11, 16));
  const [note, setNote] = useState("");
  const { pending, run } = useRunAction();
  return (
    <ActionDialog
      open={open}
      onOpenChange={setOpen}
      trigger="Extend rental"
      title="Extend rental"
      description={`Currently due back ${formatDateTime(returnAt)}. The extra period is priced with today's live rates and the reservation is moved atomically.`}
      confirmLabel="Extend rental"
      pending={pending}
      onConfirm={() => run(() => extendBooking(bookingId, date, time, note), { success: (d) => `Rental extended · ${formatINR(d.added)} added`, onSuccess: () => setOpen(false) })}
    >
      <div className="grid grid-cols-2 gap-3">
        <Field label="New return date">
          <Input type="date" value={date} min={cur.slice(0, 10)} onChange={(e) => setDate(e.target.value)} required />
        </Field>
        <Field label="Time">
          <Input type="time" value={time} onChange={(e) => setTime(e.target.value)} required />
        </Field>
      </div>
      <Field label="Note (optional)">
        <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Requested on WhatsApp" />
      </Field>
    </ActionDialog>
  );
}

export function CompleteBookingDialog({ bookingId, balance, depositSettled }: { bookingId: string; balance: number; depositSettled: boolean }) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [force, setForce] = useState(false);
  const [blocked, setBlocked] = useState<string | null>(balance > 0 ? `₹${balance} is still due.` : !depositSettled ? "The security deposit refund has not been recorded." : null);
  const { pending, run } = useRunAction();
  return (
    <ActionDialog
      open={open}
      onOpenChange={setOpen}
      trigger={
        <>
          <CheckCircle2 /> Complete booking
        </>
      }
      triggerVariant="default"
      title="Complete booking"
      description="Closes the booking. Normally requires the balance to be paid and the deposit settled."
      confirmLabel={force ? "Force complete" : "Complete booking"}
      destructive={force}
      pending={pending}
      confirmDisabled={force && note.trim().length < 3}
      onConfirm={() =>
        run(() => completeBooking(bookingId, note.trim(), force), {
          onSuccess: () => setOpen(false),
          onError: (e) => setBlocked(e),
        })
      }
    >
      {blocked && (
        <div className="space-y-2 rounded-lg border border-amber-300/60 bg-amber-50/60 p-3 text-sm dark:bg-amber-950/20">
          <p className="font-medium">Not ready to complete: {blocked}</p>
          <label className="flex items-start gap-2">
            <Checkbox checked={force} onCheckedChange={(c) => setForce(c === true)} className="mt-0.5" />
            <span>Complete anyway (e.g. balance written off). A reason is required.</span>
          </label>
        </div>
      )}
      <Field label={force ? "Reason (required)" : "Note (optional)"}>
        <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
    </ActionDialog>
  );
}

// ------------------------------------------------------------------ staff, notes, calls

export function AssignStaffSelect({ bookingId, staff, current }: { bookingId: string; staff: StaffOption[]; current: string | null }) {
  const { pending, run } = useRunAction();
  return (
    <div className="flex items-center gap-2">
      <OpsSelect
        value={current ?? "none"}
        disabled={pending}
        ariaLabel="Assigned staff"
        onValueChange={(v) => run(() => assignStaff(bookingId, v === "none" ? null : v))}
        options={[{ value: "none", label: "Unassigned" }, ...staff.map((s) => ({ value: s.id, label: `${s.full_name} · ${s.role.replace("_", " ")}` }))]}
      />
      {pending && <Loader2 className="size-4 animate-spin text-muted-foreground" />}
    </div>
  );
}

export function AddNoteForm({ bookingId, placeholder = "Internal note (only staff can see this)" }: { bookingId: string; placeholder?: string }) {
  const [body, setBody] = useState("");
  const { pending, run } = useRunAction();
  const id = useId();
  return (
    <form
      className="space-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (!body.trim()) return;
        run(() => addBookingNote(bookingId, body.trim()), { onSuccess: () => setBody("") });
      }}
    >
      <Label htmlFor={id} className="sr-only">
        Internal note
      </Label>
      <Textarea id={id} rows={2} value={body} onChange={(e) => setBody(e.target.value)} placeholder={placeholder} />
      <div className="flex justify-end">
        <Button type="submit" size="sm" variant="secondary" disabled={pending || !body.trim()}>
          {pending && <Loader2 className="size-3.5 animate-spin" />} Add note
        </Button>
      </div>
    </form>
  );
}

export function LogCallDialog({ bookingId }: { bookingId: string }) {
  const [open, setOpen] = useState(false);
  const [summary, setSummary] = useState("");
  const { pending, run } = useRunAction();
  return (
    <ActionDialog
      open={open}
      onOpenChange={setOpen}
      trigger="Log a call"
      triggerVariant="ghost"
      title="Log a phone call"
      confirmLabel="Save"
      pending={pending}
      confirmDisabled={summary.trim().length < 2}
      onConfirm={() => run(() => logCall(bookingId, summary.trim()), { onSuccess: () => { setOpen(false); setSummary(""); } })}
    >
      <Field label="Summary">
        <Textarea rows={3} value={summary} onChange={(e) => setSummary(e.target.value)} placeholder="e.g. Customer will pay the advance by 6 pm" />
      </Field>
    </ActionDialog>
  );
}
