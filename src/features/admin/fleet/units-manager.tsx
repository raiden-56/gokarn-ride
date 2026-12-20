"use client";

import Link from "next/link";
import { useState } from "react";
import { AlertTriangle, Archive, CheckCircle2, ChevronDown, Gauge, Fuel, MoreHorizontal, Pencil, Plus, Wrench } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Panel } from "@/components/admin/page-header";
import { BookingStatusBadge, UnitStatusBadge } from "@/components/shared/booking-status-badge";
import { EmptyState } from "@/components/shared/empty-state";
import { Money } from "@/components/shared/money";
import { formatDate, formatDateTime, formatINR } from "@/lib/format";
import { localDateKey, todayKey, addDaysToKey } from "@/lib/time";
import { cn } from "@/lib/utils";
import type { FleetUnit, MaintenanceBlock } from "@/types/db";
import type { UnitDetail } from "./queries";
import { archiveUnit, completeMaintenance, createMaintenance, saveUnit, setUnitStatus } from "./actions";
import { ConfirmDialog, Field, numStr, SimpleSelect, SubmitButton, toNum, useRunner } from "./kit";

const FUEL_LEVELS = [
  { value: "empty", label: "Empty" },
  { value: "quarter", label: "¼ tank" },
  { value: "half", label: "½ tank" },
  { value: "three_quarter", label: "¾ tank" },
  { value: "full", label: "Full" },
];
const fuelLabel = (v: string) => FUEL_LEVELS.find((f) => f.value === v)?.label ?? v;

const SERVICE_TYPES = [
  { value: "service", label: "Scheduled service" },
  { value: "repair", label: "Repair" },
  { value: "inspection", label: "Inspection" },
  { value: "tyres", label: "Tyres" },
  { value: "insurance", label: "Insurance / paperwork" },
  { value: "cleaning", label: "Deep cleaning" },
  { value: "other", label: "Other" },
];

function expiryTone(date: string | null): "ok" | "soon" | "expired" | "none" {
  if (!date) return "none";
  const today = todayKey();
  if (date < today) return "expired";
  if (date <= addDaysToKey(today, 30)) return "soon";
  return "ok";
}

function ExpiryLine({ label, date }: { label: string; date: string | null }) {
  const tone = expiryTone(date);
  return (
    <span className={cn("inline-flex items-center gap-1", tone === "expired" && "text-destructive", tone === "soon" && "text-amber-700 dark:text-amber-300")}>
      {(tone === "expired" || tone === "soon") && <AlertTriangle className="size-3.5" />}
      {label}: {date ? formatDate(date) : "—"}
      {tone === "expired" && " (expired)"}
    </span>
  );
}

export function UnitsManager({ vehicleId, units, canEdit }: { vehicleId: string; units: UnitDetail[]; canEdit: boolean }) {
  const { pending, run } = useRunner();
  const [editing, setEditing] = useState<FleetUnit | "new" | null>(null);
  const [maintFor, setMaintFor] = useState<FleetUnit | null>(null);
  const [completeBlock, setCompleteBlock] = useState<MaintenanceBlock | null>(null);
  const [archiveFor, setArchiveFor] = useState<FleetUnit | null>(null);

  const active = units.filter((u) => !u.unit.archived_at);
  const archived = units.filter((u) => u.unit.archived_at);

  return (
    <Panel
      title="Registered units"
      description="Physical scooters of this model. Customers book the model; a unit is assigned on approval."
      actions={
        canEdit && (
          <Button size="sm" onClick={() => setEditing("new")}>
            <Plus /> Add unit
          </Button>
        )
      }
    >
      {active.length === 0 ? (
        <EmptyState title="No units registered" description="Add at least one registered scooter so this vehicle can be booked." />
      ) : (
        <ul className="space-y-3">
          {active.map((d) => (
            <UnitCard
              key={d.unit.id}
              d={d}
              canEdit={canEdit}
              pending={pending}
              onEdit={() => setEditing(d.unit)}
              onMaintenance={() => setMaintFor(d.unit)}
              onComplete={setCompleteBlock}
              onArchive={() => setArchiveFor(d.unit)}
              onStatus={(s) => run(() => setUnitStatus(d.unit.id, s))}
            />
          ))}
        </ul>
      )}

      {archived.length > 0 && (
        <details className="mt-4 rounded-lg border bg-muted/30 p-3 text-sm">
          <summary className="cursor-pointer text-muted-foreground">Archived units ({archived.length})</summary>
          <ul className="mt-2 space-y-1">
            {archived.map((d) => (
              <li key={d.unit.id} className="flex justify-between gap-2">
                <span className="font-mono">{d.unit.registration_number}</span>
                <span className="text-muted-foreground">{d.history.length} rentals · archived {formatDate(d.unit.archived_at)}</span>
              </li>
            ))}
          </ul>
        </details>
      )}

      {editing && <UnitDialog vehicleId={vehicleId} unit={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
      {maintFor && <MaintenanceDialog unit={maintFor} onClose={() => setMaintFor(null)} />}
      {completeBlock && <CompleteMaintenanceDialog block={completeBlock} onClose={() => setCompleteBlock(null)} />}
      <ConfirmDialog
        open={!!archiveFor}
        onOpenChange={(o) => !o && setArchiveFor(null)}
        title={`Archive ${archiveFor?.registration_number ?? "unit"}?`}
        description="The unit will no longer be assigned to bookings. Its rental and maintenance history is kept."
        confirmLabel="Archive unit"
        pending={pending}
        onConfirm={() => archiveFor && run(() => archiveUnit(archiveFor.id), { onSuccess: () => setArchiveFor(null) })}
      />
    </Panel>
  );
}

function UnitCard({
  d,
  canEdit,
  pending,
  onEdit,
  onMaintenance,
  onComplete,
  onArchive,
  onStatus,
}: {
  d: UnitDetail;
  canEdit: boolean;
  pending: boolean;
  onEdit: () => void;
  onMaintenance: () => void;
  onComplete: (b: MaintenanceBlock) => void;
  onArchive: () => void;
  onStatus: (s: "available" | "maintenance" | "inactive") => void;
}) {
  const { unit: u, liveStatus, lastReading, maintenance, history } = d;
  const openBlocks = maintenance.filter((m) => !m.completed_at);
  const maintCost = maintenance.reduce((n, m) => n + Number(m.cost ?? 0), 0);
  const odo = lastReading && lastReading.odometer_km >= u.odometer_km ? lastReading.odometer_km : u.odometer_km;
  const fuel = lastReading?.fuel_level ?? u.fuel_level;
  return (
    <li className="rounded-xl border bg-background">
      <div className="flex flex-wrap items-start gap-3 p-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-md border bg-card px-2 py-0.5 font-mono text-sm font-semibold tracking-wide">{u.registration_number}</span>
            {u.nickname && <span className="text-sm font-medium">“{u.nickname}”</span>}
            <UnitStatusBadge status={liveStatus} />
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            {[u.color, u.year].filter(Boolean).join(" · ") || "No colour/year recorded"}
            {d.nextBookingAt && <> · next booking {formatDateTime(d.nextBookingAt)}</>}
          </p>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs">
            <span className="inline-flex items-center gap-1">
              <Gauge className="size-3.5 text-muted-foreground" /> {odo.toLocaleString("en-IN")} km
            </span>
            <span className="inline-flex items-center gap-1">
              <Fuel className="size-3.5 text-muted-foreground" /> {fuelLabel(fuel)}
            </span>
            {lastReading && (
              <span className="text-muted-foreground">
                from {lastReading.source} on {formatDate(lastReading.at)}
              </span>
            )}
          </div>
          <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
            <ExpiryLine label="Insurance" date={u.insurance_valid_until} />
            <ExpiryLine label="PUC" date={u.puc_valid_until} />
            <span>Last service: {u.last_service_at ? formatDate(u.last_service_at) : "—"}</span>
          </div>
          {u.notes && <p className="mt-2 text-xs text-foreground/80">{u.notes}</p>}
        </div>
        {canEdit && (
          <div className="flex items-center gap-1">
            <Button variant="outline" size="sm" onClick={onMaintenance}>
              <Wrench /> Maintenance
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label="Unit actions" disabled={pending} />}>
                <MoreHorizontal />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52">
                <DropdownMenuItem onClick={onEdit}>
                  <Pencil /> Edit unit
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                {u.status !== "rented" &&
                  (["available", "maintenance", "inactive"] as const)
                    .filter((s) => s !== u.status)
                    .map((s) => (
                      <DropdownMenuItem key={s} onClick={() => onStatus(s)}>
                        Mark {s === "available" ? "available" : s === "maintenance" ? "under maintenance" : "inactive"}
                      </DropdownMenuItem>
                    ))}
                {u.status === "rented" && <p className="px-2 py-1.5 text-xs text-muted-foreground">Status changes when the return is recorded.</p>}
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive" onClick={onArchive} disabled={u.status === "rented"}>
                  <Archive /> Archive unit
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        )}
      </div>

      {openBlocks.length > 0 && (
        <div className="space-y-1.5 border-t bg-red-50/40 px-3 py-2 dark:bg-red-950/10">
          {openBlocks.map((m) => (
            <div key={m.id} className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span>
                <Wrench className="mr-1 inline size-3.5 text-destructive" />
                <strong>{m.reason}</strong> · {formatDateTime(m.starts_at)} → {formatDateTime(m.ends_at)}
              </span>
              {canEdit && (
                <Button size="xs" variant="outline" onClick={() => onComplete(m)}>
                  <CheckCircle2 /> Mark complete
                </Button>
              )}
            </div>
          ))}
        </div>
      )}

      <details className="group border-t">
        <summary className="flex cursor-pointer list-none items-center justify-between px-3 py-2 text-xs text-muted-foreground hover:text-foreground">
          <span>
            {history.length} {history.length === 1 ? "rental" : "rentals"} · {maintenance.length} maintenance{" "}
            {maintenance.length === 1 ? "record" : "records"}
            {maintCost > 0 && <> · {formatINR(maintCost)} spent</>}
          </span>
          <ChevronDown className="size-4 transition-transform group-open:rotate-180" />
        </summary>
        <div className="grid gap-4 px-3 pb-3 md:grid-cols-2">
          <div>
            <p className="mb-1.5 text-xs font-semibold">Rental history</p>
            {history.length === 0 ? (
              <p className="text-xs text-muted-foreground">No rentals yet.</p>
            ) : (
              <ul className="max-h-64 divide-y overflow-y-auto rounded-lg border text-xs">
                {history.map((b) => (
                  <li key={b.id}>
                    <Link href={`/admin/bookings/${b.id}`} className="flex items-center justify-between gap-2 px-2.5 py-2 hover:bg-muted/50">
                      <span className="min-w-0">
                        <span className="font-mono font-medium">{b.reference}</span>
                        <span className="block truncate text-muted-foreground">
                          {b.customer_snapshot?.full_name ?? "Customer"} · {formatDate(b.pickup_at)} – {formatDate(b.return_at)}
                        </span>
                      </span>
                      <span className="flex shrink-0 flex-col items-end gap-1">
                        <BookingStatusBadge status={b.status} />
                        <Money value={b.total_amount} className="text-muted-foreground" />
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div>
            <p className="mb-1.5 text-xs font-semibold">Maintenance records</p>
            {maintenance.length === 0 ? (
              <p className="text-xs text-muted-foreground">No maintenance recorded.</p>
            ) : (
              <ul className="max-h-64 divide-y overflow-y-auto rounded-lg border text-xs">
                {maintenance.map((m) => (
                  <li key={m.id} className="px-2.5 py-2">
                    <div className="flex justify-between gap-2">
                      <span className="font-medium">{m.reason}</span>
                      <span className="tabular">{m.cost !== null ? formatINR(m.cost) : "—"}</span>
                    </div>
                    <p className="text-muted-foreground">
                      {SERVICE_TYPES.find((s) => s.value === m.service_type)?.label ?? m.service_type} · {formatDate(m.starts_at)} – {formatDate(m.ends_at)} ·{" "}
                      {m.completed_at ? `completed ${formatDate(m.completed_at)}` : "open"}
                    </p>
                    {m.notes && <p className="mt-0.5 text-foreground/70">{m.notes}</p>}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </details>
    </li>
  );
}

function UnitDialog({ vehicleId, unit, onClose }: { vehicleId: string; unit: FleetUnit | null; onClose: () => void }) {
  const { pending, run } = useRunner();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [f, setF] = useState({
    registration_number: unit?.registration_number ?? "",
    nickname: unit?.nickname ?? "",
    color: unit?.color ?? "",
    year: numStr(unit?.year),
    odometer_km: String(unit?.odometer_km ?? 0),
    fuel_level: unit?.fuel_level ?? "full",
    insurance_valid_until: unit?.insurance_valid_until ?? "",
    puc_valid_until: unit?.puc_valid_until ?? "",
    last_service_at: unit?.last_service_at ?? "",
    notes: unit?.notes ?? "",
  });
  const bind = (k: keyof typeof f) => ({
    id: `u-${k}`,
    value: f[k],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF((p) => ({ ...p, [k]: e.target.value })),
    "aria-invalid": !!errors[k] || undefined,
  });

  function submit(e: React.FormEvent) {
    e.preventDefault();
    run(
      async () => {
        const res = await saveUnit({
          id: unit?.id,
          vehicle_id: vehicleId,
          registration_number: f.registration_number,
          nickname: f.nickname,
          color: f.color,
          year: toNum(f.year),
          odometer_km: toNum(f.odometer_km) ?? 0,
          fuel_level: f.fuel_level,
          insurance_valid_until: f.insurance_valid_until || null,
          puc_valid_until: f.puc_valid_until || null,
          last_service_at: f.last_service_at || null,
          notes: f.notes,
        });
        setErrors(res.ok ? {} : (res.fieldErrors ?? {}));
        return res;
      },
      { onSuccess: onClose },
    );
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <form onSubmit={submit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>{unit ? `Edit ${unit.registration_number}` : "Register a unit"}</DialogTitle>
            <DialogDescription>Registration numbers are only visible to staff, never on the public website.</DialogDescription>
          </DialogHeader>
          <div className="grid max-h-[60vh] gap-3 overflow-y-auto px-0.5 sm:grid-cols-2">
            <Field label="Registration number" htmlFor="u-registration_number" error={errors.registration_number}>
              <Input {...bind("registration_number")} placeholder="KA 30 AB 1234" className="font-mono uppercase" required />
            </Field>
            <Field label="Nickname" htmlFor="u-nickname" hint="Optional, e.g. “Blue 2”">
              <Input {...bind("nickname")} />
            </Field>
            <Field label="Colour" htmlFor="u-color">
              <Input {...bind("color")} />
            </Field>
            <Field label="Year" htmlFor="u-year" error={errors.year}>
              <Input {...bind("year")} type="number" min={1990} max={2100} />
            </Field>
            <Field label="Odometer (km)" htmlFor="u-odometer_km" error={errors.odometer_km}>
              <Input {...bind("odometer_km")} type="number" min={0} />
            </Field>
            <Field label="Fuel level">
              <SimpleSelect value={f.fuel_level} onChange={(v) => setF((p) => ({ ...p, fuel_level: v }))} options={FUEL_LEVELS} />
            </Field>
            <Field label="Insurance valid until" htmlFor="u-insurance_valid_until">
              <Input {...bind("insurance_valid_until")} type="date" />
            </Field>
            <Field label="PUC valid until" htmlFor="u-puc_valid_until">
              <Input {...bind("puc_valid_until")} type="date" />
            </Field>
            <Field label="Last service" htmlFor="u-last_service_at">
              <Input {...bind("last_service_at")} type="date" />
            </Field>
            <Field label="Notes" htmlFor="u-notes" className="sm:col-span-2">
              <Textarea {...bind("notes")} rows={2} />
            </Field>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <SubmitButton type="submit" pending={pending}>
              {unit ? "Save unit" : "Add unit"}
            </SubmitButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function nowLocalInput(offsetHours = 0) {
  const d = new Date(Date.now() + offsetHours * 3_600_000);
  const key = localDateKey(d);
  const t = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(d);
  return `${key}T${t}`;
}

function MaintenanceDialog({ unit, onClose }: { unit: FleetUnit; onClose: () => void }) {
  const { pending, run } = useRunner();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [f, setF] = useState({
    starts_at: nowLocalInput(),
    ends_at: nowLocalInput(24),
    reason: "",
    service_type: "service",
    cost: "",
    notes: "",
  });
  const bind = (k: keyof typeof f) => ({
    id: `m-${k}`,
    value: f[k],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF((p) => ({ ...p, [k]: e.target.value })),
    "aria-invalid": !!errors[k] || undefined,
  });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            run(
              async () => {
                const res = await createMaintenance({ unit_id: unit.id, ...f, cost: toNum(f.cost) });
                setErrors(res.ok ? {} : (res.fieldErrors ?? {}));
                return res;
              },
              { onSuccess: onClose },
            );
          }}
        >
          <DialogHeader>
            <DialogTitle>Schedule maintenance · {unit.registration_number}</DialogTitle>
            <DialogDescription>
              The unit is blocked from bookings for this period. If it is already held, reserved or rented then, you&apos;ll be told before anything changes.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="From (IST)" htmlFor="m-starts_at" error={errors.starts_at}>
              <Input {...bind("starts_at")} type="datetime-local" required />
            </Field>
            <Field label="Until (IST)" htmlFor="m-ends_at" error={errors.ends_at}>
              <Input {...bind("ends_at")} type="datetime-local" required />
            </Field>
            <Field label="Reason" htmlFor="m-reason" error={errors.reason} className="sm:col-span-2">
              <Input {...bind("reason")} placeholder="Oil change and brake pads" required />
            </Field>
            <Field label="Type">
              <SimpleSelect value={f.service_type} onChange={(v) => setF((p) => ({ ...p, service_type: v }))} options={SERVICE_TYPES} />
            </Field>
            <Field label="Estimated cost (₹)" htmlFor="m-cost">
              <Input {...bind("cost")} type="number" min={0} />
            </Field>
            <Field label="Notes" htmlFor="m-notes" className="sm:col-span-2">
              <Textarea {...bind("notes")} rows={2} />
            </Field>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <SubmitButton type="submit" pending={pending}>
              Block unit
            </SubmitButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function CompleteMaintenanceDialog({ block, onClose }: { block: MaintenanceBlock; onClose: () => void }) {
  const { pending, run } = useRunner();
  const [cost, setCost] = useState(numStr(block.cost));
  const [notes, setNotes] = useState(block.notes);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Complete maintenance</DialogTitle>
          <DialogDescription>{block.reason}. The unit becomes bookable again right away.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <Field label="Final cost (₹)" htmlFor="c-cost">
            <Input id="c-cost" type="number" min={0} value={cost} onChange={(e) => setCost(e.target.value)} />
          </Field>
          <Field label="Work done / notes" htmlFor="c-notes">
            <Textarea id="c-notes" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </Field>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <SubmitButton pending={pending} onClick={() => run(() => completeMaintenance(block.id, toNum(cost), notes), { onSuccess: onClose })}>
            Mark complete
          </SubmitButton>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
