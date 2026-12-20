import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { AlertTriangle, ArrowLeft, Ban, CalendarClock, FileText, History, KeyRound, MessageSquare, Phone, Receipt, ShieldCheck, Truck, Undo2, UserRound } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Panel } from "@/components/admin/page-header";
import { BookingStatusBadge, DeliveryStatusBadge, DepositStatusBadge, PaymentStatusBadge, VerificationBadge } from "@/components/shared/booking-status-badge";
import { StatusBadge } from "@/components/shared/status-badge";
import { QuoteBreakdown } from "@/components/shared/quote-breakdown";
import { Money } from "@/components/shared/money";
import { hasMinRole, hasPermission, requireRole } from "@/lib/auth";
import { formatDateTime, formatDays, formatINR, formatRelative } from "@/lib/format";
import { BOOKING_STATUS, PENDING_REQUEST_STATUSES } from "@/lib/status";
import { cn } from "@/lib/utils";
import { loadBookingDetail } from "@/features/admin/ops/booking-detail-data";
import { isPast } from "@/features/admin/ops/clock";
import { DeliveryDetailsBlock, KeyValue, MiniStat, SectionAnchor, TelLink, WhatsAppChatLink } from "@/features/admin/ops/components/display";
import {
  AddNoteForm,
  AdjustQuoteDialog,
  ApproveDialog,
  AssignStaffSelect,
  CancelDialog,
  CompleteBookingDialog,
  ConfirmBookingDialog,
  ExtendRentalDialog,
  HoldControls,
  LogCallDialog,
  MarkStatusButtons,
  ProposeAlternativeDialog,
  RejectDialog,
  RequoteDialog,
} from "@/features/admin/ops/components/booking-tools";
import { CreateRefundDialog, DepositActions, MarkRefundProcessedDialog, RecordPaymentDialog, VerifyPaymentButtons } from "@/features/admin/ops/components/payment-tools";
import { HandoverForm, ReturnInspectionForm } from "@/features/admin/ops/components/rental-forms";
import { WhatsAppComposer } from "@/features/admin/ops/components/whatsapp-composer";
import { DeliveryTaskCard } from "@/features/admin/ops/components/delivery-task";
import { PrivateFileLink } from "@/features/admin/ops/components/kit";
import { FUEL_LABEL, PAYMENT_KIND_LABEL, PAYMENT_METHOD_LABEL, SOURCE_LABEL } from "@/features/admin/ops/types";
import type { CommunicationLog } from "@/types/db";

export const metadata: Metadata = { title: "Booking" };

const COMM_LABEL: Record<CommunicationLog["action"], string> = {
  link_opened: "WhatsApp opened (not confirmed as sent)",
  api_sent: "Sent via WhatsApp API",
  api_failed: "WhatsApp API failed",
  call_logged: "Phone call",
  email_sent: "Email sent",
  note: "Note",
};

export default async function BookingDetailPage({ params }: PageProps<"/admin/bookings/[id]">) {
  const { id } = await params;
  const user = await requireRole("staff", `/admin/bookings/${id}`);
  if (!z.uuid().safeParse(id).success) notFound();
  const data = await loadBookingDetail(id, user);
  if (!data) notFound();

  const { b, items, snapshots, overrides, history, notes, payments, deposit, refunds, tasks, handover, ret, comms, settings, templates, staff, names, zones, extras, vehicles, freeUnits, cloudEnabled } = data;
  const isAdmin = hasMinRole(user, "admin");
  const canRecord = hasPermission(user, "payments.record");
  const canVerify = hasPermission(user, "payments.verify");
  const canManageDeliveries = hasPermission(user, "deliveries.manage");
  const s = b.status;
  const pending = PENDING_REQUEST_STATUSES.includes(s);
  const terminal = ["completed", "cancelled", "rejected", "no_show", "expired"].includes(s);
  const total = Number(b.total_amount);
  const paid = Number(b.amount_paid);
  const advance = Number(b.advance_required);
  const balance = Math.max(0, total - paid);
  const hasDelivery = b.pickup_mode === "delivery" || b.return_mode === "delivery";
  const overdue = (s === "active" || s === "handed_over") && isPast(b.return_at);
  const phone = b.customer?.phone ?? b.customer_snapshot?.phone ?? null;
  const zoneName = (zid: string | null) => zones.find((z) => z.id === zid)?.name ?? null;
  const extraName = (eid: string) => extras.find((e) => e.id === eid)?.name ?? "Extra";
  const depositInfo = {
    amount_required: Number(deposit?.amount_required ?? b.deposit_amount),
    amount_collected: Number(deposit?.amount_collected ?? 0),
    deduction_amount: Number(deposit?.deduction_amount ?? 0),
    refund_amount: Number(deposit?.refund_amount ?? 0),
    status: deposit?.status ?? ("pending" as const),
  };
  const depositSettled = depositInfo.amount_collected <= 0 || ["refunded", "partially_refunded", "forfeited"].includes(depositInfo.status);
  const unitLabel = b.unit ? `${b.unit.registration_number}${b.unit.nickname ? ` · ${b.unit.nickname}` : ""}` : "Not assigned";
  const refundableRental = Math.max(0, paid - Number(b.amount_refunded));
  const requoteBooking = {
    id: b.id,
    vehicle_id: b.vehicle_id,
    pickup_at: b.pickup_at,
    return_at: b.return_at,
    pickup_mode: b.pickup_mode,
    return_mode: b.return_mode,
    pickup_zone_id: b.pickup_zone_id,
    return_zone_id: b.return_zone_id,
    extras: b.extras ?? [],
    coupon_code: b.coupon_code,
    riders: b.riders,
  };
  const proposal = b.alternative_proposal as { vehicle_name?: string | null; pickup?: string | null; return?: string | null; message?: string } | null;

  // ---------------------------------------------------------- primary action
  let primary: React.ReactNode = null;
  if (pending && isAdmin) {
    primary = <ApproveDialog bookingId={b.id} vehicleId={b.vehicle_id} pickupAt={b.pickup_at} returnAt={b.return_at} initialUnits={freeUnits} holdHours={settings.hold_expiry_hours} triggerSize="default" />;
  } else if (s === "awaiting_payment") {
    primary =
      isAdmin && paid >= advance ? (
        <ConfirmBookingDialog bookingId={b.id} paid={paid} advance={advance} size="default" />
      ) : canRecord ? (
        <RecordPaymentDialog bookingId={b.id} reference={b.reference} defaultKind="advance" defaultAmount={Math.max(0, advance - paid)} canVerify={canVerify} triggerLabel="Record advance" triggerSize="default" />
      ) : null;
  } else if (s === "confirmed") {
    primary = (
      <a href="#handover" className={buttonVariants()}>
        <KeyRound /> Start handover
      </a>
    );
  } else if (s === "active" || s === "handed_over") {
    primary = (
      <a href="#return" className={buttonVariants()}>
        <Undo2 /> Return inspection
      </a>
    );
  } else if (s === "returned") {
    primary =
      !depositSettled && canVerify ? (
        <a href="#deposit" className={buttonVariants()}>
          <ShieldCheck /> Settle deposit
        </a>
      ) : isAdmin ? (
        <CompleteBookingDialog bookingId={b.id} balance={balance} depositSettled={depositSettled} />
      ) : null;
  }

  return (
    <div className="space-y-6">
      {/* ---------------------------------------------------------- header */}
      <div className="space-y-3">
        <Link href="/admin/bookings" className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-3.5" /> Bookings
        </Link>
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-2xl font-semibold tracking-tight sm:text-3xl">{b.reference}</h1>
              <BookingStatusBadge status={s} />
              <PaymentStatusBadge status={b.payment_status} />
              {hasDelivery && <DeliveryStatusBadge status={b.delivery_status} />}
              {overdue && <StatusBadge tone="danger">Overdue</StatusBadge>}
            </div>
            <p className="text-sm text-muted-foreground">
              {b.customer_snapshot?.full_name ?? b.customer?.full_name} · {b.vehicle?.name} · {SOURCE_LABEL[b.source]} booking created {formatDateTime(b.created_at)}
              {b.created_by && names[b.created_by] ? ` by ${names[b.created_by]}` : ""}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link href={`/admin/bookings/${b.id}/invoice`} className={buttonVariants({ variant: "outline" })}>
              <FileText /> Invoice
            </Link>
            {primary}
          </div>
        </div>
        {s === "awaiting_payment" && b.hold_expires_at && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300/60 bg-amber-50/60 px-4 py-3 text-sm dark:bg-amber-950/20">
            <p className="flex items-center gap-2">
              <CalendarClock className="size-4 text-amber-700 dark:text-amber-300" />
              <span>
                <span className="font-medium">{unitLabel}</span> is held until {formatDateTime(b.hold_expires_at)} ({formatRelative(b.hold_expires_at)}). Advance {formatINR(advance)} · verified {formatINR(paid)}.
              </span>
            </p>
            {isAdmin && <HoldControls bookingId={b.id} holdExpiresAt={null} />}
          </div>
        )}
        {(b.rejection_reason || b.cancellation_reason) && (
          <div className="flex items-start gap-2 rounded-xl border border-red-300/60 bg-red-50/60 px-4 py-3 text-sm dark:bg-red-950/20">
            <Ban className="mt-0.5 size-4 text-destructive" />
            <p>
              <span className="font-medium">{s === "rejected" ? "Rejected" : BOOKING_STATUS[s].label}:</span> {b.rejection_reason ?? b.cancellation_reason}
            </p>
          </div>
        )}
        {proposal && pending && (
          <div className="rounded-xl border border-gold/50 bg-gold/10 px-4 py-3 text-sm">
            <p className="font-medium">Alternative proposed</p>
            <p className="text-muted-foreground">
              {[proposal.vehicle_name && `Vehicle: ${proposal.vehicle_name}`, proposal.pickup && `Pickup: ${proposal.pickup}`, proposal.return && `Return: ${proposal.return}`].filter(Boolean).join(" · ")}
            </p>
            {proposal.message && <p className="mt-1">“{proposal.message}”</p>}
          </div>
        )}
        {b.customer?.is_blocked && (
          <div className="flex items-center gap-2 rounded-xl border border-red-300/60 bg-red-50/60 px-4 py-3 text-sm text-destructive dark:bg-red-950/20">
            <AlertTriangle className="size-4" /> This customer is blocked.
          </div>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* ====================================================== main column */}
        <div className="min-w-0 space-y-6 lg:col-span-2">
          <Panel
            title="Rental"
            actions={
              <div className="flex flex-wrap gap-2">
                {isAdmin && (pending || s === "awaiting_payment") && <RequoteDialog booking={requoteBooking} vehicles={vehicles} zones={zones} extras={extras} />}
                {isAdmin && ["awaiting_payment", "confirmed", "active"].includes(s) && <ExtendRentalDialog bookingId={b.id} returnAt={b.return_at} />}
              </div>
            }
          >
            <div className="space-y-5">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <MiniStat label="Pickup" value={formatDateTime(b.pickup_at)} />
                <MiniStat label="Return" value={<span className={cn(overdue && "text-destructive")}>{formatDateTime(b.return_at)}</span>} />
                <MiniStat label="Duration" value={formatDays(Number(b.chargeable_days))} />
                <MiniStat label="Riders" value={b.riders} />
              </div>
              <KeyValue
                items={[
                  { label: "Vehicle", value: b.vehicle?.name },
                  { label: "Assigned unit", value: b.unit ? <span className="font-mono text-xs font-semibold">{unitLabel}</span> : <span className="text-muted-foreground">Assigned on approval</span> },
                  { label: "Extras", value: (b.extras ?? []).filter((e) => e.quantity > 0).map((e) => `${extraName(e.extra_id)} × ${e.quantity}`).join(", ") || "None" },
                  { label: "Coupon", value: b.coupon_code, hidden: !b.coupon_code },
                ]}
              />
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5 rounded-lg border p-3">
                  <p className="text-xs font-medium text-muted-foreground">{b.pickup_mode === "delivery" ? "Delivery to customer" : "Pickup at the shop"}</p>
                  {b.pickup_mode === "delivery" ? <DeliveryDetailsBlock details={b.delivery_details} zoneName={zoneName(b.pickup_zone_id)} /> : <p className="text-sm">{settings.shop_address}</p>}
                </div>
                <div className="space-y-1.5 rounded-lg border p-3">
                  <p className="text-xs font-medium text-muted-foreground">{b.return_mode === "delivery" ? "Collection from customer" : "Return to the shop"}</p>
                  {b.return_mode === "delivery" ? (
                    <DeliveryDetailsBlock details={b.collection_details ?? b.delivery_details} zoneName={zoneName(b.return_zone_id)} />
                  ) : (
                    <p className="text-sm">{settings.shop_address}</p>
                  )}
                </div>
              </div>
              {b.special_instructions && (
                <div className="rounded-lg bg-muted/60 px-3 py-2 text-sm">
                  <p className="text-xs font-medium text-muted-foreground">Customer notes</p>
                  <p className="whitespace-pre-line">{b.special_instructions}</p>
                </div>
              )}
            </div>
          </Panel>

          {/* ---------------------------------------------- handover */}
          <SectionAnchor id="handover" />
          {s === "confirmed" && (
            <Panel title="Vehicle handover" description="Recording the handover starts the rental.">
              {b.unit ? (
                <HandoverForm bookingId={b.id} unitLabel={unitLabel} helmetsIncluded={b.vehicle?.helmets_included ?? 1} defaultOdometer={b.unit.odometer_km} />
              ) : (
                <p className="text-sm text-muted-foreground">No unit is assigned yet.</p>
              )}
            </Panel>
          )}
          {handover && (
            <Panel title="Handover record" description={`${formatDateTime(handover.handed_over_at)}${handover.staff_id && names[handover.staff_id] ? ` · by ${names[handover.staff_id]}` : ""}`}>
              <KeyValue
                cols={3}
                items={[
                  { label: "Unit", value: handover.registration_number },
                  { label: "Checks", value: [handover.id_verified && "ID", handover.licence_verified && "Licence", handover.agreement_accepted && "Agreement"].filter(Boolean).join(" · ") },
                  { label: "ID type", value: handover.id_document_type || "—" },
                  { label: "Licence no.", value: handover.licence_number || "—" },
                  { label: "Odometer", value: `${handover.odometer_km} km` },
                  { label: "Fuel", value: FUEL_LABEL[handover.fuel_level] ?? handover.fuel_level },
                  { label: "Helmets", value: handover.helmets_count },
                  { label: "Existing damage", value: handover.existing_damage || "None noted" },
                  { label: "Notes", value: handover.notes, hidden: !handover.notes },
                ]}
              />
              {handover.photos?.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-3">
                  {handover.photos.map((p, i) => (
                    <PrivateFileLink key={p} path={p} label={`Photo ${i + 1}`} />
                  ))}
                </div>
              )}
            </Panel>
          )}

          {/* ---------------------------------------------- return */}
          <SectionAnchor id="return" />
          {s === "active" && (
            <Panel title="Return inspection" description="Completing the inspection frees the scooter and calculates late fees.">
              <ReturnInspectionForm
                bookingId={b.id}
                returnAt={b.return_at}
                graceMinutes={settings.grace_minutes}
                lateFeePerHour={Number(settings.late_fee_per_hour)}
                depositCollected={depositInfo.amount_collected}
                helmetsGiven={handover?.helmets_count ?? 1}
                pickupOdometer={handover?.odometer_km}
                isAdmin={isAdmin}
              />
            </Panel>
          )}
          {ret && (
            <Panel title="Return record" description={`${formatDateTime(ret.returned_at)}${ret.staff_id && names[ret.staff_id] ? ` · by ${names[ret.staff_id]}` : ""}`}>
              <KeyValue
                cols={3}
                items={[
                  { label: "Late", value: ret.is_late ? `${ret.late_minutes} min · fee ${formatINR(ret.late_fee)}` : "On time" },
                  { label: "Odometer", value: `${ret.odometer_km} km${handover ? ` (+${ret.odometer_km - handover.odometer_km} km)` : ""}` },
                  { label: "Fuel", value: FUEL_LABEL[ret.fuel_level] ?? ret.fuel_level },
                  { label: "Helmets returned", value: ret.helmets_returned },
                  { label: "New damage", value: ret.new_damage || "None" },
                  { label: "Damage charge", value: formatINR(ret.damage_charge) },
                  { label: "Extra charges", value: `${formatINR(ret.extra_charges)}${ret.extra_charges_note ? ` · ${ret.extra_charges_note}` : ""}` },
                  { label: "Deposit deduction", value: formatINR(ret.deposit_deduction) },
                  { label: "Deposit to refund", value: formatINR(ret.deposit_refund_amount) },
                  {
                    label: "Checklist",
                    value:
                      Object.entries(ret.checklist ?? {})
                        .map(([k, v]) => `${k.replace("_", " ")} ${v ? "✓" : "✗"}`)
                        .join(" · ") || "—",
                  },
                  { label: "Notes", value: ret.notes, hidden: !ret.notes },
                ]}
              />
              {ret.photos?.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-3">
                  {ret.photos.map((p, i) => (
                    <PrivateFileLink key={p} path={p} label={`Photo ${i + 1}`} />
                  ))}
                </div>
              )}
            </Panel>
          )}

          {/* ---------------------------------------------- quotation */}
          <Panel
            title="Quotation"
            description={`Version ${b.quote_version}${b.quote_valid_until && pending ? ` · valid until ${formatDateTime(b.quote_valid_until)}` : ""}${!pending && s !== "awaiting_payment" ? " · locked after confirmation" : ""}`}
            actions={isAdmin && (pending || s === "awaiting_payment") ? <AdjustQuoteDialog bookingId={b.id} currentTotal={total} /> : undefined}
          >
            <QuoteBreakdown
              items={items.map((i) => ({ kind: i.kind, label: i.label, date: i.service_date, category: i.category, quantity: Number(i.quantity), unit_amount: Number(i.unit_amount), amount: Number(i.amount) }))}
              chargeableDays={Number(b.chargeable_days)}
              total={total}
              deposit={Number(b.deposit_amount)}
              advance={advance}
              paid={paid}
            />
            {(snapshots.length > 0 || overrides.length > 0) && (
              <div className="mt-5 grid gap-4 border-t pt-4 md:grid-cols-2">
                {snapshots.length > 0 && (
                  <div>
                    <p className="mb-2 text-xs font-medium text-muted-foreground">Price snapshots</p>
                    <ul className="space-y-2 text-sm">
                      {snapshots.map((sn) => (
                        <li key={sn.id} className="flex items-baseline justify-between gap-3">
                          <span className="min-w-0">
                            <span className="font-medium">v{sn.version}</span> <span className="text-muted-foreground">· {sn.reason || "Quote"} · {formatDateTime(sn.created_at)}</span>
                          </span>
                          <Money value={sn.total_amount} className="shrink-0 font-medium" />
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {overrides.length > 0 && (
                  <div>
                    <p className="mb-2 text-xs font-medium text-muted-foreground">Manual price changes</p>
                    <ul className="space-y-2 text-sm">
                      {overrides.map((o) => (
                        <li key={o.id}>
                          <p className="tabular">
                            {formatINR(o.previous_total)} → <span className="font-medium">{formatINR(o.new_total)}</span>
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {o.reason} · {o.created_by ? names[o.created_by] ?? "Admin" : "Admin"} · {formatDateTime(o.created_at)}
                          </p>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </Panel>

          {/* ---------------------------------------------- payments */}
          <SectionAnchor id="payments" />
          <Panel
            title="Payments"
            description={`Total ${formatINR(total)} · verified ${formatINR(paid)} · balance ${formatINR(balance)}`}
            actions={
              canRecord && !["rejected", "expired"].includes(s) ? (
                <RecordPaymentDialog
                  bookingId={b.id}
                  reference={b.reference}
                  defaultKind={pending || s === "awaiting_payment" ? "advance" : "balance"}
                  defaultAmount={pending || s === "awaiting_payment" ? Math.max(0, advance - paid) : balance}
                  canVerify={canVerify}
                  triggerVariant="outline"
                />
              ) : undefined
            }
          >
            {payments.length === 0 ? (
              <p className="py-4 text-center text-sm text-muted-foreground">No payments recorded yet.{s === "awaiting_payment" ? ` Advance due: ${formatINR(Math.max(0, advance - paid))}.` : ""}</p>
            ) : (
              <ul className="divide-y">
                {payments.map((p) => (
                  <li key={p.id} className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0 space-y-0.5">
                      <p className="flex flex-wrap items-center gap-2 text-sm">
                        <Money value={p.amount} className="font-semibold" />
                        <span className="text-muted-foreground">
                          {PAYMENT_KIND_LABEL[p.kind]} · {PAYMENT_METHOD_LABEL[p.method]}
                        </span>
                        <VerificationBadge status={p.verification_status} />
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {formatDateTime(p.paid_at)}
                        {p.transaction_ref ? ` · Ref ${p.transaction_ref}` : ""}
                        {p.recorded_by ? ` · recorded by ${names[p.recorded_by] ?? "staff"}` : ""}
                        {p.verified_by && p.verification_status !== "pending" ? ` · ${p.verification_status} by ${names[p.verified_by] ?? "staff"}` : ""}
                      </p>
                      {p.rejection_reason && <p className="text-xs text-destructive">Rejected: {p.rejection_reason}</p>}
                      {p.notes && <p className="text-xs text-muted-foreground">{p.notes}</p>}
                      {p.receipt_path && <PrivateFileLink path={p.receipt_path} label="Receipt" />}
                    </div>
                    {p.verification_status === "pending" && canVerify && <VerifyPaymentButtons paymentId={p.id} amount={Number(p.amount)} />}
                  </li>
                ))}
              </ul>
            )}
            {(refunds.length > 0 || (canVerify && paid > 0)) && (
              <div className="mt-4 space-y-2 border-t pt-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-medium text-muted-foreground">Rental refunds</p>
                  {canVerify && paid > 0 && <CreateRefundDialog bookingId={b.id} maxAmount={refundableRental} />}
                </div>
                {refunds.length === 0 ? (
                  <p className="text-xs text-muted-foreground">No refunds.</p>
                ) : (
                  <ul className="space-y-2">
                    {refunds.map((r) => (
                      <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                        <span>
                          <Money value={r.amount} className="font-medium" /> <span className="text-muted-foreground">· {PAYMENT_METHOD_LABEL[r.method]} · {r.reason}</span>
                          {r.reference && <span className="text-muted-foreground"> · Ref {r.reference}</span>}
                        </span>
                        <span className="flex items-center gap-2">
                          <StatusBadge tone={r.status === "processed" ? "success" : r.status === "pending" ? "warning" : "neutral"}>{r.status}</StatusBadge>
                          {r.status === "pending" && canVerify && <MarkRefundProcessedDialog refundId={r.id} amount={Number(r.amount)} />}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </Panel>

          {/* ---------------------------------------------- deposit */}
          <SectionAnchor id="deposit" />
          <Panel
            title="Security deposit"
            actions={!terminal || s === "completed" ? <DepositActions bookingId={b.id} deposit={depositInfo} canRecord={canRecord && !pending && s !== "completed"} canVerify={canVerify} /> : undefined}
          >
            <div className="flex flex-wrap items-center gap-2 pb-3">
              <DepositStatusBadge status={depositInfo.status} />
              {deposit?.collected_at && <span className="text-xs text-muted-foreground">Collected {formatDateTime(deposit.collected_at)} {deposit.method ? `· ${PAYMENT_METHOD_LABEL[deposit.method]}` : ""}</span>}
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <MiniStat label="Required" value={formatINR(depositInfo.amount_required)} />
              <MiniStat label="Collected" value={formatINR(depositInfo.amount_collected)} />
              <MiniStat label="Deducted" value={formatINR(depositInfo.deduction_amount)} />
              <MiniStat label={deposit?.refunded_at ? "Refunded" : "To refund"} value={formatINR(deposit?.refunded_at ? depositInfo.refund_amount : Math.max(0, depositInfo.amount_collected - depositInfo.deduction_amount))} />
            </div>
            {deposit?.deduction_reason && <p className="mt-3 text-xs text-muted-foreground">Deduction: {deposit.deduction_reason}</p>}
            {deposit?.refunded_at && (
              <p className="mt-1 text-xs text-muted-foreground">
                Refunded {formatDateTime(deposit.refunded_at)}
                {deposit.refund_method ? ` · ${PAYMENT_METHOD_LABEL[deposit.refund_method]}` : ""}
                {deposit.refund_ref ? ` · Ref ${deposit.refund_ref}` : ""}
              </p>
            )}
            {pending && <p className="mt-3 text-xs text-muted-foreground">The deposit is collected at handover, after approval.</p>}
          </Panel>

          {/* ---------------------------------------------- delivery */}
          {hasDelivery && (
            <section className="space-y-3">
              <h2 className="flex items-center gap-2 text-sm font-semibold">
                <Truck className="size-4 text-muted-foreground" /> Delivery & collection
              </h2>
              {tasks.length === 0 ? (
                <p className="rounded-xl border border-dashed bg-card/50 px-4 py-6 text-center text-sm text-muted-foreground">Delivery tasks are created automatically when the request is approved.</p>
              ) : (
                <div className="grid gap-3 md:grid-cols-2">
                  {tasks.map((t) => (
                    <DeliveryTaskCard
                      key={t.id}
                      task={{ ...t, booking: { reference: b.reference, status: s, customer_name: b.customer_snapshot?.full_name ?? "", customer_phone: phone ?? "", vehicle: b.vehicle?.name ?? "", unit: b.unit?.registration_number ?? null }, zone: zoneName(t.zone_id) }}
                      staff={staff}
                      canManage={canManageDeliveries}
                      currentUserId={user.id}
                      showBooking={false}
                    />
                  ))}
                </div>
              )}
            </section>
          )}

          {/* ---------------------------------------------- communication */}
          <div className="grid gap-6 xl:grid-cols-2">
            <Panel title="WhatsApp" description="Every template, filled in for this booking.">
              <WhatsAppComposer
                bookingId={b.id}
                phone={phone}
                templates={templates}
                cloudEnabled={cloudEnabled}
                defaultKey={
                  pending ? "quotation_sent" : s === "awaiting_payment" ? (payments.length ? "booking_approved" : "advance_reminder") : s === "confirmed" ? (b.pickup_mode === "delivery" ? "delivery_confirmation" : "pickup_instructions") : s === "active" ? "return_reminder" : s === "returned" ? "deposit_refund" : terminal ? "booking_cancelled" : undefined
                }
              />
            </Panel>
            <Panel title="Communication history" actions={<LogCallDialog bookingId={b.id} />}>
              {comms.length === 0 ? (
                <p className="py-4 text-center text-sm text-muted-foreground">Nothing logged yet.</p>
              ) : (
                <ul className="max-h-[420px] space-y-3 overflow-y-auto pr-1">
                  {comms.map((c) => (
                    <li key={c.id} className="text-sm">
                      <p className="flex items-center gap-1.5 font-medium">
                        {c.channel === "phone" ? <Phone className="size-3.5 text-muted-foreground" /> : <MessageSquare className="size-3.5 text-muted-foreground" />}
                        <span className={cn(c.action === "api_failed" && "text-destructive")}>{COMM_LABEL[c.action]}</span>
                        {c.template_key && <span className="text-xs font-normal text-muted-foreground">· {c.template_key.replaceAll("_", " ")}</span>}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {formatDateTime(c.created_at)}
                        {c.created_by ? ` · ${names[c.created_by] ?? "staff"}` : ""}
                      </p>
                      {c.message && <p className="mt-1 line-clamp-3 text-xs whitespace-pre-line text-foreground/80">{c.message}</p>}
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          </div>
        </div>

        {/* ====================================================== side column */}
        <div className="min-w-0 space-y-6">
          <Panel title="Customer" actions={isAdmin && b.customer ? <Link href={`/admin/customers/${b.customer.id}`} className="text-xs font-medium text-primary hover:underline">Profile</Link> : undefined}>
            <div className="space-y-3">
              <div className="flex items-start gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                  <UserRound className="size-5" />
                </span>
                <div className="min-w-0">
                  <p className="font-medium">{b.customer?.full_name ?? b.customer_snapshot?.full_name}</p>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                    <TelLink phone={phone} />
                    <WhatsAppChatLink phone={phone} />
                  </div>
                  {(b.customer?.email ?? b.customer_snapshot?.email) && <p className="truncate text-xs text-muted-foreground">{b.customer?.email ?? b.customer_snapshot?.email}</p>}
                </div>
              </div>
              {b.customer && (
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  ID verification <VerificationBadge status={b.customer.verification_status} />
                </div>
              )}
              {isAdmin && b.customer?.admin_notes && <p className="rounded-md bg-muted/60 px-2 py-1 text-xs">{b.customer.admin_notes}</p>}
            </div>
          </Panel>

          {isAdmin && !terminal && (
            <Panel title="Actions">
              <div className="flex flex-wrap gap-2">
                {pending && (
                  <>
                    <ApproveDialog bookingId={b.id} vehicleId={b.vehicle_id} pickupAt={b.pickup_at} returnAt={b.return_at} initialUnits={freeUnits} holdHours={settings.hold_expiry_hours} />
                    <MarkStatusButtons bookingId={b.id} status={s} />
                    <ProposeAlternativeDialog bookingId={b.id} vehicleId={b.vehicle_id} pickupAt={b.pickup_at} returnAt={b.return_at} vehicles={vehicles} />
                    <RejectDialog bookingId={b.id} />
                  </>
                )}
                {s === "awaiting_payment" && <ConfirmBookingDialog bookingId={b.id} paid={paid} advance={advance} />}
                {s === "returned" && <CompleteBookingDialog bookingId={b.id} balance={balance} depositSettled={depositSettled} />}
                {["new_request", "pending_confirmation", "quotation_sent", "awaiting_payment", "confirmed"].includes(s) && <CancelDialog bookingId={b.id} status="cancelled" />}
                {s === "confirmed" && <CancelDialog bookingId={b.id} status="no_show" />}
              </div>
              {pending && (
                <p className="mt-3 text-xs text-muted-foreground">
                  {freeUnits.length > 0 ? `${freeUnits.length} unit${freeUnits.length === 1 ? "" : "s"} free right now: ${freeUnits.map((u) => u.registration_number).join(", ")}` : "No unit is free for these dates right now."}
                </p>
              )}
            </Panel>
          )}

          <Panel title="Assigned staff">
            {isAdmin ? (
              <AssignStaffSelect bookingId={b.id} staff={staff} current={b.assigned_staff_id} />
            ) : (
              <p className="text-sm">{b.assigned_staff_id ? names[b.assigned_staff_id] ?? "Staff" : "Unassigned"}</p>
            )}
          </Panel>

          <Panel title="Internal notes">
            <AddNoteForm bookingId={b.id} />
            {notes.length > 0 && (
              <ul className="mt-4 space-y-3 border-t pt-4">
                {notes.map((n) => (
                  <li key={n.id} className="text-sm">
                    <p className="whitespace-pre-line">{n.body}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {n.author_id ? names[n.author_id] ?? "Staff" : "System"} · {formatDateTime(n.created_at)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel title="Status history">
            {history.length === 0 ? (
              <p className="text-sm text-muted-foreground">No history.</p>
            ) : (
              <ol className="relative space-y-4 border-l pl-4">
                {history.map((h) => (
                  <li key={h.id} className="relative">
                    <span className="absolute top-1.5 -left-[21px] size-2.5 rounded-full border-2 border-card bg-primary" aria-hidden />
                    <div className="flex flex-wrap items-center gap-1.5 text-sm">
                      {h.from_status === h.to_status ? <span className="font-medium">Updated</span> : <BookingStatusBadge status={h.to_status} />}
                    </div>
                    {h.note && <p className="mt-1 text-xs text-foreground/80">{h.note}</p>}
                    <p className="mt-0.5 flex items-center gap-1 text-[11px] text-muted-foreground">
                      <History className="size-3" /> {formatDateTime(h.created_at)}
                      {h.changed_by ? ` · ${names[h.changed_by] ?? "user"}` : " · system"}
                    </p>
                  </li>
                ))}
              </ol>
            )}
          </Panel>

          <Link href={`/admin/bookings/${b.id}/invoice`} className={cn(buttonVariants({ variant: "outline" }), "w-full")}>
            <Receipt /> Printable invoice / receipt
          </Link>
        </div>
      </div>
    </div>
  );
}
