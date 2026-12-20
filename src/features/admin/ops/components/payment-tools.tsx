"use client";

// Payment, deposit and refund dialogs (manual cash / UPI / bank verification).

import { useState } from "react";
import { Check, IndianRupee, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { createRefund, markRefundProcessed, recordDeposit, recordPayment, verifyPayment } from "@/features/admin/booking-actions";
import { formatINR } from "@/lib/format";
import type { DepositStatus, PaymentKind, PaymentMethod } from "@/types/db";
import { PAYMENT_KIND_LABEL, PAYMENT_METHOD_LABEL } from "../types";
import { ActionDialog, Field, OpsSelect, PrivateUploader, ReasonDialog, localInputToIso, nowLocalInput, useRunAction } from "./kit";

const METHOD_OPTIONS = (Object.keys(PAYMENT_METHOD_LABEL) as PaymentMethod[]).map((m) => ({ value: m, label: PAYMENT_METHOD_LABEL[m] }));
const KIND_OPTIONS = (Object.keys(PAYMENT_KIND_LABEL) as PaymentKind[]).map((k) => ({ value: k, label: PAYMENT_KIND_LABEL[k] }));

export function RecordPaymentDialog({
  bookingId,
  reference,
  defaultKind = "advance",
  defaultAmount,
  canVerify,
  triggerLabel = "Record payment",
  triggerVariant = "default",
  triggerSize = "sm",
  open: openProp,
  onOpenChange,
  hideTrigger,
}: {
  bookingId: string;
  reference?: string;
  defaultKind?: PaymentKind;
  defaultAmount?: number;
  canVerify: boolean;
  triggerLabel?: string;
  triggerVariant?: "default" | "outline" | "secondary";
  triggerSize?: "sm" | "default";
  open?: boolean;
  onOpenChange?: (o: boolean) => void;
  hideTrigger?: boolean;
}) {
  const [innerOpen, setInnerOpen] = useState(false);
  const open = openProp ?? innerOpen;
  const setOpen = onOpenChange ?? setInnerOpen;
  const initial = () => ({
    kind: defaultKind as PaymentKind,
    amount: defaultAmount && defaultAmount > 0 ? String(Math.round(defaultAmount)) : "",
    method: "upi" as PaymentMethod,
    transactionRef: "",
    paidAt: nowLocalInput(),
    notes: "",
    verify: false,
    receipt: [] as string[],
  });
  const [f, setF] = useState(initial);
  const { pending, run } = useRunAction();
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));
  const needsRef = f.method === "upi";
  return (
    <ActionDialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (o) setF(initial());
      }}
      trigger={
        hideTrigger ? undefined : (
          <>
            <IndianRupee /> {triggerLabel}
          </>
        )
      }
      triggerVariant={triggerVariant}
      triggerSize={triggerSize}
      title={reference ? `Record payment · ${reference}` : "Record payment"}
      description="Record money actually received. UPI and bank payments stay “pending” until someone with verification rights checks the bank/UPI app."
      confirmLabel={f.verify ? "Record & verify" : "Record payment"}
      pending={pending}
      confirmDisabled={!(Number(f.amount) > 0) || (needsRef && f.transactionRef.trim().length < 4)}
      onConfirm={() =>
        run(
          () =>
            recordPayment({
              bookingId,
              kind: f.kind,
              amount: Number(f.amount),
              method: f.method,
              transactionRef: f.transactionRef.trim(),
              paidAt: localInputToIso(f.paidAt),
              receiptPath: f.receipt[0] ?? "",
              notes: f.notes,
              verify: canVerify && f.verify,
            }),
          { onSuccess: () => setOpen(false) },
        )
      }
    >
      <div className="grid grid-cols-2 gap-3">
        <Field label="Payment for">
          <OpsSelect value={f.kind} onValueChange={(v) => set("kind", v as PaymentKind)} options={KIND_OPTIONS} />
        </Field>
        <Field label="Amount (₹)">
          <Input type="number" inputMode="decimal" min={1} value={f.amount} onChange={(e) => set("amount", e.target.value)} required />
        </Field>
        <Field label="Method">
          <OpsSelect value={f.method} onValueChange={(v) => set("method", v as PaymentMethod)} options={METHOD_OPTIONS} />
        </Field>
        <Field label="Paid at">
          <Input type="datetime-local" value={f.paidAt} onChange={(e) => set("paidAt", e.target.value)} required />
        </Field>
      </div>
      <Field label={needsRef ? "UPI UTR / transaction reference (required)" : "Transaction reference"} hint={needsRef ? "12-digit UTR from the customer's UPI app. Duplicate references are rejected." : undefined}>
        <Input value={f.transactionRef} onChange={(e) => set("transactionRef", e.target.value)} required={needsRef} placeholder={needsRef ? "e.g. 435612345678" : "Optional"} />
      </Field>
      <Field label="Receipt / screenshot (optional)">
        <PrivateUploader folder={`receipts/${bookingId}`} paths={f.receipt} onChange={(p) => set("receipt", p)} multiple={false} label="Upload receipt" />
      </Field>
      <Field label="Notes">
        <Textarea rows={2} value={f.notes} onChange={(e) => set("notes", e.target.value)} />
      </Field>
      {canVerify && (
        <label className="flex items-start gap-2 rounded-lg border bg-primary/5 p-3 text-sm">
          <Checkbox checked={f.verify} onCheckedChange={(c) => set("verify", c === true)} className="mt-0.5" />
          <span>
            <span className="font-medium">Verify now</span> — I have checked that this money was received.
          </span>
        </label>
      )}
    </ActionDialog>
  );
}

export function VerifyPaymentButtons({ paymentId, amount, compact }: { paymentId: string; amount: number; compact?: boolean }) {
  const { pending, run } = useRunAction();
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <Button size={compact ? "xs" : "sm"} disabled={pending} onClick={() => run(() => verifyPayment(paymentId, true))}>
        <Check /> Verify {compact ? "" : formatINR(amount)}
      </Button>
      <ReasonDialog
        trigger={
          <>
            <X /> Reject
          </>
        }
        triggerVariant="destructive"
        triggerSize={compact ? "xs" : "sm"}
        title="Reject payment"
        description="Use this when the money was not received (e.g. UTR not found). The booking's paid amount is unchanged."
        confirmLabel="Reject payment"
        placeholder="e.g. UTR not found in UPI statement"
        onSubmit={(r) => verifyPayment(paymentId, false, r)}
      />
    </div>
  );
}

// ------------------------------------------------------------------ deposits

export interface DepositInfo {
  amount_required: number;
  amount_collected: number;
  deduction_amount: number;
  refund_amount: number;
  status: DepositStatus;
}

export function DepositActions({ bookingId, deposit, canRecord, canVerify, size = "sm" }: { bookingId: string; deposit: DepositInfo; canRecord: boolean; canVerify: boolean; size?: "sm" | "xs" }) {
  const held = deposit.status === "collected" || deposit.status === "refund_pending";
  return (
    <div className="flex flex-wrap gap-2">
      {canRecord && deposit.status === "pending" && <CollectDepositDialog bookingId={bookingId} required={deposit.amount_required} size={size} />}
      {canRecord && held && <DeductDepositDialog bookingId={bookingId} deposit={deposit} size={size} />}
      {canVerify && held && <RefundDepositDialog bookingId={bookingId} deposit={deposit} size={size} />}
    </div>
  );
}

function CollectDepositDialog({ bookingId, required, size }: { bookingId: string; required: number; size: "sm" | "xs" }) {
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ amount: String(required || ""), method: "cash" as PaymentMethod, ref: "", notes: "" });
  const { pending, run } = useRunAction();
  return (
    <ActionDialog
      open={open}
      onOpenChange={setOpen}
      trigger="Collect deposit"
      triggerVariant="default"
      triggerSize={size}
      title="Collect security deposit"
      description={`Required: ${formatINR(required)}. Deposits are tracked separately from rental payments.`}
      confirmLabel="Record deposit"
      pending={pending}
      confirmDisabled={!(Number(f.amount) > 0) || (f.method === "upi" && f.ref.trim().length < 4)}
      onConfirm={() => run(() => recordDeposit(bookingId, "collect", { amount: Number(f.amount), method: f.method, transactionRef: f.ref.trim(), notes: f.notes }), { onSuccess: () => setOpen(false) })}
    >
      <div className="grid grid-cols-2 gap-3">
        <Field label="Amount (₹)">
          <Input type="number" min={1} value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} required />
        </Field>
        <Field label="Method">
          <OpsSelect value={f.method} onValueChange={(v) => setF({ ...f, method: v as PaymentMethod })} options={METHOD_OPTIONS} />
        </Field>
      </div>
      <Field label={f.method === "upi" ? "UTR (required for UPI)" : "Reference (optional)"}>
        <Input value={f.ref} onChange={(e) => setF({ ...f, ref: e.target.value })} />
      </Field>
      <Field label="Notes">
        <Input value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} />
      </Field>
    </ActionDialog>
  );
}

function DeductDepositDialog({ bookingId, deposit, size }: { bookingId: string; deposit: DepositInfo; size: "sm" | "xs" }) {
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState(deposit.deduction_amount ? String(deposit.deduction_amount) : "");
  const [reason, setReason] = useState("");
  const { pending, run } = useRunAction();
  return (
    <ActionDialog
      open={open}
      onOpenChange={setOpen}
      trigger="Deduct"
      triggerSize={size}
      title="Deduct from deposit"
      description={`Collected ${formatINR(deposit.amount_collected)}. This sets the total deduction (it replaces any earlier deduction).`}
      confirmLabel="Save deduction"
      pending={pending}
      confirmDisabled={Number(amount) < 0 || Number(amount) > deposit.amount_collected || reason.trim().length < 3}
      onConfirm={() => run(() => recordDeposit(bookingId, "deduct", { amount: Number(amount) || 0, reason: reason.trim() }), { onSuccess: () => setOpen(false) })}
    >
      <Field label="Total deduction (₹)">
        <Input type="number" min={0} max={deposit.amount_collected} value={amount} onChange={(e) => setAmount(e.target.value)} required />
      </Field>
      <Field label="Reason (required)">
        <Textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Scratched side panel, fuel below pickup level" />
      </Field>
    </ActionDialog>
  );
}

function RefundDepositDialog({ bookingId, deposit, size }: { bookingId: string; deposit: DepositInfo; size: "sm" | "xs" }) {
  const max = Math.max(0, deposit.amount_collected - deposit.deduction_amount);
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ amount: String(max), method: "upi" as PaymentMethod, ref: "", notes: "" });
  const { pending, run } = useRunAction();
  const amt = Number(f.amount);
  return (
    <ActionDialog
      open={open}
      onOpenChange={setOpen}
      trigger="Refund deposit"
      triggerVariant="default"
      triggerSize={size}
      title="Refund security deposit"
      description={`Collected ${formatINR(deposit.amount_collected)} − deductions ${formatINR(deposit.deduction_amount)} = up to ${formatINR(max)} refundable. Refunding ₹0 marks the deposit forfeited.`}
      confirmLabel="Record refund"
      pending={pending}
      confirmDisabled={!(amt >= 0) || amt > max || f.amount === ""}
      onConfirm={() => run(() => recordDeposit(bookingId, "refund", { amount: amt, method: f.method, transactionRef: f.ref.trim(), notes: f.notes }), { onSuccess: () => setOpen(false) })}
    >
      <div className="grid grid-cols-2 gap-3">
        <Field label="Refund amount (₹)">
          <Input type="number" min={0} max={max} value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} required />
        </Field>
        <Field label="Method">
          <OpsSelect value={f.method} onValueChange={(v) => setF({ ...f, method: v as PaymentMethod })} options={METHOD_OPTIONS} />
        </Field>
      </div>
      <Field label="Refund reference / UTR">
        <Input value={f.ref} onChange={(e) => setF({ ...f, ref: e.target.value })} />
      </Field>
      <Field label="Notes">
        <Input value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} />
      </Field>
    </ActionDialog>
  );
}

// ------------------------------------------------------------------ rental refunds

export function CreateRefundDialog({ bookingId, maxAmount }: { bookingId: string; maxAmount: number }) {
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ amount: maxAmount > 0 ? String(maxAmount) : "", method: "upi" as PaymentMethod, reference: "", reason: "", processed: false });
  const { pending, run } = useRunAction();
  return (
    <ActionDialog
      open={open}
      onOpenChange={setOpen}
      trigger={
        <>
          <Plus /> Refund payment
        </>
      }
      title="Refund rental payment"
      description="For refunds of rental payments (e.g. after a cancellation). Security deposits are refunded from the deposit card."
      confirmLabel="Record refund"
      pending={pending}
      confirmDisabled={!(Number(f.amount) > 0) || f.reason.trim().length < 3}
      onConfirm={() =>
        run(() => createRefund(bookingId, { amount: Number(f.amount), method: f.method, reference: f.reference.trim(), reason: f.reason.trim(), processed: f.processed }), { onSuccess: () => setOpen(false) })
      }
    >
      <div className="grid grid-cols-2 gap-3">
        <Field label="Amount (₹)">
          <Input type="number" min={1} value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} required />
        </Field>
        <Field label="Method">
          <OpsSelect value={f.method} onValueChange={(v) => setF({ ...f, method: v as PaymentMethod })} options={METHOD_OPTIONS} />
        </Field>
      </div>
      <Field label="Reason (required)">
        <Textarea rows={2} value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} />
      </Field>
      <label className="flex items-center gap-2 text-sm">
        <Checkbox checked={f.processed} onCheckedChange={(c) => setF({ ...f, processed: c === true })} /> Already paid out
      </label>
      {f.processed && (
        <Field label="Refund reference / UTR">
          <Input value={f.reference} onChange={(e) => setF({ ...f, reference: e.target.value })} />
        </Field>
      )}
    </ActionDialog>
  );
}

export function MarkRefundProcessedDialog({ refundId, amount }: { refundId: string; amount: number }) {
  const [open, setOpen] = useState(false);
  const [ref, setRef] = useState("");
  const { pending, run } = useRunAction();
  return (
    <ActionDialog
      open={open}
      onOpenChange={setOpen}
      trigger="Mark processed"
      triggerSize="xs"
      title="Mark refund as paid out"
      description={`Confirm that ${formatINR(amount)} has been sent back to the customer.`}
      confirmLabel="Mark processed"
      pending={pending}
      onConfirm={() => run(() => markRefundProcessed(refundId, ref.trim()), { onSuccess: () => setOpen(false) })}
    >
      <Field label="Reference / UTR (optional)">
        <Input value={ref} onChange={(e) => setRef(e.target.value)} />
      </Field>
    </ActionDialog>
  );
}
