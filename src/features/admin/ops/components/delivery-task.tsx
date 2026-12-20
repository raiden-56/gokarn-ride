"use client";

import Link from "next/link";
import { useState } from "react";
import { Bike, Clock, KeyRound, PackageCheck, Truck, Undo2 } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { DeliveryStatusBadge } from "@/components/shared/booking-status-badge";
import { updateDeliveryTask } from "@/features/admin/booking-actions";
import { formatDateShort, formatTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { DeliveryStatus } from "@/types/db";
import type { StaffOption } from "../types";
import { isPast } from "../clock";
import { MapLink, TelLink } from "./display";
import { ActionDialog, Field, OpsSelect, useRunAction } from "./kit";

export interface DeliveryTaskView {
  id: string;
  booking_id: string;
  kind: "delivery" | "collection";
  scheduled_at: string;
  slot: string | null;
  address: string;
  hotel_name: string;
  maps_link: string;
  contact_phone: string;
  instructions: string;
  assigned_to: string | null;
  status: DeliveryStatus;
  notes: string;
  booking?: {
    reference: string;
    status: string;
    customer_name: string;
    customer_phone: string;
    vehicle: string;
    unit: string | null;
  } | null;
  zone?: string | null;
}

const NEXT: Record<"delivery" | "collection", Partial<Record<DeliveryStatus, { to: DeliveryStatus; label: string }[]>>> = {
  delivery: {
    not_assigned: [{ to: "out_for_delivery", label: "Out for delivery" }],
    assigned: [{ to: "out_for_delivery", label: "Out for delivery" }],
    out_for_delivery: [{ to: "delivered", label: "Mark delivered" }],
  },
  collection: {
    not_assigned: [{ to: "collected", label: "Mark collected" }],
    assigned: [{ to: "collected", label: "Mark collected" }],
    collection_scheduled: [{ to: "collected", label: "Mark collected" }],
    out_for_delivery: [{ to: "collected", label: "Mark collected" }],
  },
};

export function DeliveryTaskCard({
  task,
  staff,
  canManage,
  currentUserId,
  showBooking = true,
}: {
  task: DeliveryTaskView;
  staff: StaffOption[];
  canManage: boolean;
  currentUserId: string;
  showBooking?: boolean;
}) {
  const { pending, run } = useRunAction();
  const canUpdate = canManage || task.assigned_to === currentUserId;
  const done = ["delivered", "collected", "completed"].includes(task.status);
  const overdue = !done && isPast(task.scheduled_at);
  const actions = NEXT[task.kind][task.status] ?? [];
  const assignee = staff.find((s) => s.id === task.assigned_to);
  const bookingStatus = task.booking?.status;
  const Icon = task.kind === "delivery" ? Truck : Undo2;
  return (
    <article className={cn("flex h-full flex-col gap-3 rounded-xl border bg-card p-4", done && "opacity-70", overdue && "border-amber-300/70")}>
      <header className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-2.5">
          <span className={cn("mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg", task.kind === "delivery" ? "bg-primary/10 text-primary" : "bg-gold/20 text-[#7a5523] dark:text-gold")}>
            <Icon className="size-4" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold">{task.kind === "delivery" ? "Delivery" : "Collection"}</p>
            <p className={cn("flex items-center gap-1 text-xs tabular", overdue ? "font-medium text-amber-700 dark:text-amber-300" : "text-muted-foreground")}>
              <Clock className="size-3" /> {formatDateShort(task.scheduled_at)} · {formatTime(task.scheduled_at)}
              {task.slot ? ` · slot ${task.slot}` : ""}
              {overdue ? " · overdue" : ""}
            </p>
          </div>
        </div>
        <DeliveryStatusBadge status={task.status} />
      </header>

      {showBooking && task.booking && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <div className="min-w-0">
            <p className="truncate font-medium">{task.booking.customer_name || "Customer"}</p>
            <p className="flex items-center gap-1 text-xs text-muted-foreground">
              <Bike className="size-3" /> {task.booking.vehicle}
              {task.booking.unit ? ` · ${task.booking.unit}` : ""}
            </p>
          </div>
          <Link href={`/admin/bookings/${task.booking_id}`} className="font-mono text-xs font-semibold text-primary hover:underline">
            {task.booking.reference}
          </Link>
        </div>
      )}

      <div className="space-y-1 text-sm">
        {task.hotel_name && <p className="font-medium">{task.hotel_name}</p>}
        {task.address && <p className="text-muted-foreground">{task.address}</p>}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <TelLink phone={task.contact_phone || task.booking?.customer_phone} className="text-xs" />
          <MapLink href={task.maps_link || (task.address ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([task.hotel_name, task.address, "Gokarna"].filter(Boolean).join(", "))}` : "")} />
          {task.zone && <span className="text-xs text-muted-foreground">Zone: {task.zone}</span>}
        </div>
        {task.instructions && <p className="rounded-md bg-muted/60 px-2 py-1 text-xs text-muted-foreground">“{task.instructions}”</p>}
        {task.notes && <p className="text-xs text-muted-foreground">Note: {task.notes}</p>}
      </div>

      <div className="mt-auto space-y-2 border-t pt-3">
        {canManage ? (
          <OpsSelect
            size="sm"
            value={task.assigned_to ?? "none"}
            disabled={pending}
            ariaLabel="Assign staff"
            onValueChange={(v) => run(() => updateDeliveryTask(task.id, { assignedTo: v === "none" ? null : v }), { success: "Assignment updated." })}
            options={[{ value: "none", label: "Unassigned" }, ...staff.map((s) => ({ value: s.id, label: s.full_name }))]}
          />
        ) : (
          <p className="text-xs text-muted-foreground">Assigned to: {assignee?.full_name ?? "nobody yet"}</p>
        )}
        <div className="flex flex-wrap gap-2">
          {canUpdate &&
            !done &&
            actions.map((a) => (
              <Button key={a.to} size="sm" variant={a.to === "out_for_delivery" ? "outline" : "default"} disabled={pending} onClick={() => run(() => updateDeliveryTask(task.id, { status: a.to }))}>
                {a.to === "collected" || a.to === "delivered" ? <PackageCheck /> : <Truck />} {a.label}
              </Button>
            ))}
          {task.kind === "delivery" && bookingStatus === "confirmed" && (
            <Link href={`/admin/bookings/${task.booking_id}#handover`} className={buttonVariants({ size: "sm", variant: "secondary" })}>
              <KeyRound /> Handover
            </Link>
          )}
          {task.kind === "collection" && bookingStatus === "active" && (
            <Link href={`/admin/bookings/${task.booking_id}#return`} className={buttonVariants({ size: "sm", variant: "secondary" })}>
              <Undo2 /> Return inspection
            </Link>
          )}
          {canUpdate && <EditTaskDialog task={task} />}
        </div>
      </div>
    </article>
  );
}

function EditTaskDialog({ task }: { task: DeliveryTaskView }) {
  const [open, setOpen] = useState(false);
  const [slot, setSlot] = useState(task.slot ?? "");
  const [notes, setNotes] = useState(task.notes ?? "");
  const { pending, run } = useRunAction();
  return (
    <ActionDialog
      open={open}
      onOpenChange={setOpen}
      trigger="Slot & notes"
      triggerVariant="ghost"
      title={`Edit ${task.kind}`}
      confirmLabel="Save"
      pending={pending}
      onConfirm={() => run(() => updateDeliveryTask(task.id, { slot, notes }), { onSuccess: () => setOpen(false) })}
    >
      <Field label="Time slot">
        <Input value={slot} onChange={(e) => setSlot(e.target.value)} placeholder="e.g. 9:00–10:00" />
      </Field>
      <Field label="Notes for the rider">
        <Textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </Field>
    </ActionDialog>
  );
}
