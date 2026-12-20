"use client";

// Vehicle handover (confirmed -> active) and return inspection (active -> returned).

import { useMemo, useState } from "react";
import { AlertTriangle, KeyRound, Loader2, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { completeReturn, startRental } from "@/features/admin/booking-actions";
import { formatDateTime, formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";
import { FUEL_LEVELS } from "../types";
import { Field, OpsSelect, PrivateUploader, localInputToIso, nowLocalInput, useRunAction } from "./kit";

type Fuel = (typeof FUEL_LEVELS)[number]["value"];
const FUEL_OPTIONS = FUEL_LEVELS.map((f) => ({ value: f.value, label: f.label }));

function CheckRow({ checked, onChange, children, required }: { checked: boolean; onChange: (v: boolean) => void; children: React.ReactNode; required?: boolean }) {
  return (
    <label className={cn("flex cursor-pointer items-start gap-3 rounded-lg border p-3 text-sm transition-colors", checked ? "border-primary/40 bg-primary/5" : "hover:bg-muted/50")}>
      <Checkbox checked={checked} onCheckedChange={(c) => onChange(c === true)} className="mt-0.5" />
      <span>
        {children}
        {required && <span className="ml-1 text-xs text-muted-foreground">(required)</span>}
      </span>
    </label>
  );
}

export function HandoverForm({ bookingId, unitLabel, helmetsIncluded, defaultOdometer }: { bookingId: string; unitLabel: string; helmetsIncluded: number; defaultOdometer?: number }) {
  const [f, setF] = useState({
    idVerified: false,
    licenceVerified: false,
    agreementAccepted: false,
    idDocumentType: "Aadhaar",
    licenceNumber: "",
    fuelLevel: "full" as Fuel,
    odometerKm: defaultOdometer ? String(defaultOdometer) : "",
    helmetsCount: String(Math.min(3, helmetsIncluded || 1)),
    existingDamage: "",
    notes: "",
    photos: [] as string[],
  });
  const { pending, run } = useRunAction();
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));
  const ready = f.idVerified && f.licenceVerified && f.agreementAccepted && f.odometerKm !== "";
  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        if (!ready) return toast.error("Complete the ID, licence and agreement checks and enter the odometer reading.");
        run(() =>
          startRental(bookingId, {
            idVerified: f.idVerified,
            licenceVerified: f.licenceVerified,
            agreementAccepted: f.agreementAccepted,
            idDocumentType: f.idDocumentType,
            licenceNumber: f.licenceNumber.trim(),
            photos: f.photos,
            existingDamage: f.existingDamage,
            fuelLevel: f.fuelLevel,
            odometerKm: Number(f.odometerKm),
            helmetsCount: Number(f.helmetsCount),
            notes: f.notes,
          }),
        );
      }}
    >
      <p className="text-sm text-muted-foreground">
        Handing over <span className="font-medium text-foreground">{unitLabel}</span>. All three checks are required before the keys go out.
      </p>
      <div className="grid gap-2 sm:grid-cols-3">
        <CheckRow checked={f.idVerified} onChange={(v) => set("idVerified", v)} required>
          Original ID verified
        </CheckRow>
        <CheckRow checked={f.licenceVerified} onChange={(v) => set("licenceVerified", v)} required>
          Driving licence verified
        </CheckRow>
        <CheckRow checked={f.agreementAccepted} onChange={(v) => set("agreementAccepted", v)} required>
          Rental agreement accepted
        </CheckRow>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Field label="ID type">
          <OpsSelect value={f.idDocumentType} onValueChange={(v) => set("idDocumentType", v)} options={["Aadhaar", "Passport", "Voter ID", "PAN", "Other"].map((x) => ({ value: x, label: x }))} />
        </Field>
        <Field label="Licence number">
          <Input value={f.licenceNumber} onChange={(e) => set("licenceNumber", e.target.value)} autoCapitalize="characters" />
        </Field>
        <Field label="Odometer (km)">
          <Input type="number" inputMode="numeric" min={0} value={f.odometerKm} onChange={(e) => set("odometerKm", e.target.value)} required />
        </Field>
        <Field label="Fuel level">
          <OpsSelect value={f.fuelLevel} onValueChange={(v) => set("fuelLevel", v as Fuel)} options={FUEL_OPTIONS} />
        </Field>
        <Field label="Helmets given">
          <OpsSelect value={f.helmetsCount} onValueChange={(v) => set("helmetsCount", v)} options={["0", "1", "2", "3"].map((n) => ({ value: n, label: n }))} />
        </Field>
      </div>
      <Field label="Existing damage (before the ride)">
        <Textarea rows={2} value={f.existingDamage} onChange={(e) => set("existingDamage", e.target.value)} placeholder="e.g. Small scratch on left mirror" />
      </Field>
      <Field label="Vehicle photos" hint="Front, back, both sides and the odometer. Stored privately.">
        <PrivateUploader folder={`handover/${bookingId}`} paths={f.photos} onChange={(p) => set("photos", p)} />
      </Field>
      <Field label="Notes">
        <Textarea rows={2} value={f.notes} onChange={(e) => set("notes", e.target.value)} />
      </Field>
      <div className="flex justify-end">
        <Button type="submit" size="lg" disabled={pending || !ready} className="w-full sm:w-auto">
          {pending ? <Loader2 className="size-4 animate-spin" /> : <KeyRound />} Record handover & start rental
        </Button>
      </div>
    </form>
  );
}

const CHECKLIST = [
  { key: "body", label: "Body & panels" },
  { key: "tyres", label: "Tyres" },
  { key: "lights", label: "Lights & indicators" },
  { key: "brakes", label: "Brakes" },
  { key: "mirrors", label: "Mirrors" },
  { key: "keys", label: "Keys returned" },
  { key: "documents", label: "Vehicle documents" },
  { key: "helmets_ok", label: "Helmets undamaged" },
];

export function ReturnInspectionForm({
  bookingId,
  returnAt,
  graceMinutes,
  lateFeePerHour,
  depositCollected,
  helmetsGiven,
  pickupOdometer,
  isAdmin,
}: {
  bookingId: string;
  returnAt: string;
  graceMinutes: number;
  lateFeePerHour: number;
  depositCollected: number;
  helmetsGiven: number;
  pickupOdometer?: number;
  isAdmin: boolean;
}) {
  const [f, setF] = useState({
    returnedAt: nowLocalInput(),
    fuelLevel: "full" as Fuel,
    odometerKm: "",
    helmetsReturned: String(helmetsGiven),
    newDamage: "",
    damageCharge: "",
    extraCharges: "",
    extraChargesNote: "",
    depositDeduction: "",
    waiveLateFee: false,
    needsMaintenance: false,
    notes: "",
    photos: [] as string[],
  });
  const [checklist, setChecklist] = useState<Record<string, boolean>>(Object.fromEntries(CHECKLIST.map((c) => [c.key, false])));
  const [result, setResult] = useState<{ late_minutes: number; late_fee: number; added: number } | null>(null);
  const { pending, run } = useRunAction();
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));

  const late = useMemo(() => {
    if (!f.returnedAt) return null;
    const returned = new Date(localInputToIso(f.returnedAt)).getTime();
    const due = new Date(returnAt).getTime();
    const mins = Math.ceil((returned - due) / 60_000);
    if (mins <= graceMinutes) return null;
    return { mins, hours: Math.ceil(mins / 60) };
  }, [f.returnedAt, returnAt, graceMinutes]);

  const charges = (Number(f.extraCharges) || 0) + (Number(f.damageCharge) || 0);
  const needsNote = charges > 0 && (f.extraChargesNote || f.newDamage).trim().length < 3;
  const deduction = Number(f.depositDeduction) || 0;

  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        if (f.odometerKm === "") return toast.error("Enter the odometer reading.");
        if (needsNote) return toast.error("Describe the extra or damage charges.");
        run(
          () =>
            completeReturn(bookingId, {
              returnedAt: localInputToIso(f.returnedAt),
              photos: f.photos,
              fuelLevel: f.fuelLevel,
              odometerKm: Number(f.odometerKm),
              newDamage: f.newDamage,
              damageCharge: Number(f.damageCharge) || 0,
              extraCharges: Number(f.extraCharges) || 0,
              extraChargesNote: f.extraChargesNote,
              helmetsReturned: Number(f.helmetsReturned),
              checklist,
              depositDeduction: deduction,
              waiveLateFee: isAdmin && f.waiveLateFee,
              needsMaintenance: f.needsMaintenance,
              notes: f.notes,
            }),
          {
            success: (d) => (d.late_minutes > 0 ? `Returned ${d.late_minutes} min late · late fee ${formatINR(d.late_fee)}` : "Return inspection completed."),
            onSuccess: (d) => setResult(d),
          },
        );
      }}
    >
      <div className="rounded-lg border bg-muted/40 px-3 py-2 text-sm">
        Due back <span className="font-medium">{formatDateTime(returnAt)}</span> · grace {graceMinutes} min · late fee {formatINR(lateFeePerHour)}/h
        {late && (
          <p className="mt-1 flex items-center gap-1.5 font-medium text-amber-700 dark:text-amber-300">
            <AlertTriangle className="size-4" /> {late.mins} min late → about {late.hours} h × {formatINR(lateFeePerHour)} (final fee calculated by the system{isAdmin && f.waiveLateFee ? ", waived" : ""})
          </p>
        )}
      </div>
      {result && (
        <div className="rounded-lg border border-primary/30 bg-primary/5 px-3 py-2 text-sm">
          Late by {result.late_minutes} min · late fee {formatINR(result.late_fee)} · total added {formatINR(result.added)}
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Returned at">
          <Input type="datetime-local" value={f.returnedAt} onChange={(e) => set("returnedAt", e.target.value)} required />
        </Field>
        <Field label="Odometer (km)" hint={pickupOdometer ? `At pickup: ${pickupOdometer} km` : undefined}>
          <Input type="number" inputMode="numeric" min={pickupOdometer ?? 0} value={f.odometerKm} onChange={(e) => set("odometerKm", e.target.value)} required />
        </Field>
        <Field label="Fuel level">
          <OpsSelect value={f.fuelLevel} onValueChange={(v) => set("fuelLevel", v as Fuel)} options={FUEL_OPTIONS} />
        </Field>
        <Field label={`Helmets returned (given ${helmetsGiven})`}>
          <OpsSelect value={f.helmetsReturned} onValueChange={(v) => set("helmetsReturned", v)} options={["0", "1", "2", "3"].map((n) => ({ value: n, label: n }))} />
        </Field>
      </div>
      <div>
        <p className="mb-2 text-xs font-medium text-foreground/80">Inspection checklist (tick what is OK)</p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {CHECKLIST.map((c) => (
            <label key={c.key} className={cn("flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm", checklist[c.key] && "border-primary/40 bg-primary/5")}>
              <Checkbox checked={checklist[c.key]} onCheckedChange={(v) => setChecklist((x) => ({ ...x, [c.key]: v === true }))} />
              {c.label}
            </label>
          ))}
        </div>
      </div>
      <Field label="New damage">
        <Textarea rows={2} value={f.newDamage} onChange={(e) => set("newDamage", e.target.value)} placeholder="Leave empty if none" />
      </Field>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Damage charge (₹)">
          <Input type="number" min={0} value={f.damageCharge} onChange={(e) => set("damageCharge", e.target.value)} />
        </Field>
        <Field label="Other extra charges (₹)">
          <Input type="number" min={0} value={f.extraCharges} onChange={(e) => set("extraCharges", e.target.value)} />
        </Field>
        <Field label="Deduct from deposit (₹)" hint={`Deposit held: ${formatINR(depositCollected)}`} error={deduction > depositCollected ? "More than the deposit held" : undefined}>
          <Input type="number" min={0} max={depositCollected} value={f.depositDeduction} onChange={(e) => set("depositDeduction", e.target.value)} />
        </Field>
      </div>
      {charges > 0 && (
        <Field label="Charges description (required)" error={needsNote ? "Describe what the charges are for" : undefined}>
          <Input value={f.extraChargesNote} onChange={(e) => set("extraChargesNote", e.target.value)} placeholder="e.g. Fuel top-up, cleaning, broken indicator" />
        </Field>
      )}
      <Field label="Return photos">
        <PrivateUploader folder={`returns/${bookingId}`} paths={f.photos} onChange={(p) => set("photos", p)} />
      </Field>
      <div className="grid gap-2 sm:grid-cols-2">
        {isAdmin && late && (
          <label className="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm">
            <Checkbox checked={f.waiveLateFee} onCheckedChange={(c) => set("waiveLateFee", c === true)} /> Waive the late fee (admin)
          </label>
        )}
        <label className="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm">
          <Checkbox checked={f.needsMaintenance} onCheckedChange={(c) => set("needsMaintenance", c === true)} /> Send scooter to maintenance
        </label>
      </div>
      <Field label="Notes">
        <Textarea rows={2} value={f.notes} onChange={(e) => set("notes", e.target.value)} />
      </Field>
      <div className="flex justify-end">
        <Button type="submit" size="lg" disabled={pending || deduction > depositCollected} className="w-full sm:w-auto">
          {pending ? <Loader2 className="size-4 animate-spin" /> : <Undo2 />} Complete return inspection
        </Button>
      </div>
    </form>
  );
}
