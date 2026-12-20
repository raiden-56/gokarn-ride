"use client";

import { useState } from "react";
import { MapPin, Package, Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Panel } from "@/components/admin/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { DeliveryZone, RentalExtra } from "@/types/db";
import { ConfirmDialog, Field, numStr, SubmitButton, toNum, useRunner } from "@/features/admin/fleet/kit";
import { deleteExtra, deleteZone, saveExtra, saveZone, setExtraActive, setZoneActive } from "./actions";

export function DeliveryExtrasManager({ zones, extras, deliveryEnabled }: { zones: DeliveryZone[]; extras: RentalExtra[]; deliveryEnabled: boolean }) {
  const { pending, run } = useRunner();
  const [zoneEdit, setZoneEdit] = useState<DeliveryZone | "new" | null>(null);
  const [extraEdit, setExtraEdit] = useState<RentalExtra | "new" | null>(null);
  const [del, setDel] = useState<{ kind: "zone" | "extra"; id: string; name: string } | null>(null);

  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <Panel
        title="Delivery zones"
        description="Hotel / stay delivery and collection fees by area."
        actions={
          <Button size="sm" onClick={() => setZoneEdit("new")}>
            <Plus /> Add zone
          </Button>
        }
      >
        {!deliveryEnabled && (
          <p className="mb-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
            Delivery is currently switched off in Business settings, so customers won&apos;t see these zones yet.
          </p>
        )}
        {zones.length === 0 ? (
          <EmptyState icon={MapPin} title="No delivery zones" description="Add zones such as Gokarna town, Kudle or Om Beach with their fees." />
        ) : (
          <ul className="divide-y rounded-lg border">
            {zones.map((z) => (
              <li key={z.id} className={cn("flex flex-wrap items-start gap-3 p-3", !z.is_active && "opacity-60")}>
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{z.name}</p>
                  {z.description && <p className="text-xs text-muted-foreground">{z.description}</p>}
                  {z.areas.length > 0 && <p className="mt-1 text-xs text-foreground/70">{z.areas.join(", ")}</p>}
                  <p className="mt-1 text-xs text-muted-foreground">
                    Delivery {formatINR(z.delivery_fee)} · Collection {formatINR(z.collection_fee)}
                    {z.approx_distance_km !== null && ` · ~${z.approx_distance_km} km`}
                    {z.min_rental_hours ? ` · min ${z.min_rental_hours} h` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  <Switch size="sm" checked={z.is_active} disabled={pending} aria-label="Offered" onCheckedChange={(c) => run(() => setZoneActive(z.id, c))} />
                  <Button variant="ghost" size="icon-sm" aria-label="Edit zone" onClick={() => setZoneEdit(z)}>
                    <Pencil />
                  </Button>
                  <Button variant="ghost" size="icon-sm" aria-label="Delete zone" onClick={() => setDel({ kind: "zone", id: z.id, name: z.name })}>
                    <Trash2 className="text-destructive" />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel
        title="Rental extras"
        description="Optional add-ons customers can choose when booking."
        actions={
          <Button size="sm" onClick={() => setExtraEdit("new")}>
            <Plus /> Add extra
          </Button>
        }
      >
        {extras.length === 0 ? (
          <EmptyState icon={Package} title="No extras" description="e.g. an extra helmet, phone holder or rain poncho." />
        ) : (
          <ul className="divide-y rounded-lg border">
            {extras.map((e) => (
              <li key={e.id} className={cn("flex flex-wrap items-start gap-3 p-3", !e.is_active && "opacity-60")}>
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{e.name}</p>
                  {e.description && <p className="text-xs text-muted-foreground">{e.description}</p>}
                  <p className="mt-1 text-xs text-muted-foreground">
                    {formatINR(e.price)} {e.per_day ? "per day" : "per rental"} · up to {e.max_quantity}
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  <Switch size="sm" checked={e.is_active} disabled={pending} aria-label="Offered" onCheckedChange={(c) => run(() => setExtraActive(e.id, c))} />
                  <Button variant="ghost" size="icon-sm" aria-label="Edit extra" onClick={() => setExtraEdit(e)}>
                    <Pencil />
                  </Button>
                  <Button variant="ghost" size="icon-sm" aria-label="Delete extra" onClick={() => setDel({ kind: "extra", id: e.id, name: e.name })}>
                    <Trash2 className="text-destructive" />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      {zoneEdit && <ZoneDialog zone={zoneEdit === "new" ? null : zoneEdit} onClose={() => setZoneEdit(null)} />}
      {extraEdit && <ExtraDialog extra={extraEdit === "new" ? null : extraEdit} onClose={() => setExtraEdit(null)} />}
      <ConfirmDialog
        open={!!del}
        onOpenChange={(o) => !o && setDel(null)}
        title={`Delete “${del?.name ?? ""}”?`}
        description="This cannot be undone. If it has been used on bookings, switch it off instead."
        confirmLabel="Delete"
        pending={pending}
        onConfirm={() => del && run(() => (del.kind === "zone" ? deleteZone(del.id) : deleteExtra(del.id)), { onSuccess: () => setDel(null) })}
      />
    </div>
  );
}

function ZoneDialog({ zone, onClose }: { zone: DeliveryZone | null; onClose: () => void }) {
  const { pending, run } = useRunner();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [f, setF] = useState({
    name: zone?.name ?? "",
    description: zone?.description ?? "",
    areas: zone?.areas.join(", ") ?? "",
    approx_distance_km: numStr(zone?.approx_distance_km),
    delivery_fee: numStr(zone?.delivery_fee ?? 0),
    collection_fee: numStr(zone?.collection_fee ?? 0),
    min_rental_hours: numStr(zone?.min_rental_hours),
    is_active: zone?.is_active ?? true,
    sort_order: String(zone?.sort_order ?? 0),
  });
  const bind = (k: Exclude<keyof typeof f, "is_active">) => ({
    id: `z-${k}`,
    value: f[k],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF((p) => ({ ...p, [k]: e.target.value })),
  });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{zone ? "Edit delivery zone" : "New delivery zone"}</DialogTitle>
          <DialogDescription>Fees apply to new quotations only.</DialogDescription>
        </DialogHeader>
        <div className="grid max-h-[60vh] gap-3 overflow-y-auto px-0.5 sm:grid-cols-2">
          <Field label="Zone name" htmlFor="z-name" error={errors.name} className="sm:col-span-2">
            <Input {...bind("name")} placeholder="Gokarna town" />
          </Field>
          <Field label="Description" htmlFor="z-description" className="sm:col-span-2">
            <Textarea {...bind("description")} rows={2} />
          </Field>
          <Field label="Areas / landmarks" htmlFor="z-areas" hint="Comma separated, e.g. Main beach, Car Street" className="sm:col-span-2">
            <Input {...bind("areas")} />
          </Field>
          <Field label="Delivery fee (₹)" htmlFor="z-delivery_fee" error={errors.delivery_fee}>
            <Input {...bind("delivery_fee")} type="number" min={0} />
          </Field>
          <Field label="Collection fee (₹)" htmlFor="z-collection_fee" error={errors.collection_fee}>
            <Input {...bind("collection_fee")} type="number" min={0} />
          </Field>
          <Field label="Approx. distance (km)" htmlFor="z-approx_distance_km">
            <Input {...bind("approx_distance_km")} type="number" min={0} step="0.1" />
          </Field>
          <Field label="Minimum rental (hours)" htmlFor="z-min_rental_hours" hint="Optional">
            <Input {...bind("min_rental_hours")} type="number" min={1} />
          </Field>
          <Field label="Sort order" htmlFor="z-sort_order">
            <Input {...bind("sort_order")} type="number" min={0} />
          </Field>
          <label className="flex items-center gap-2 self-end pb-2 text-sm">
            <Switch checked={f.is_active} onCheckedChange={(c) => setF((p) => ({ ...p, is_active: c }))} /> Offered to customers
          </label>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <SubmitButton
            pending={pending}
            onClick={() =>
              run(
                async () => {
                  const res = await saveZone({
                    id: zone?.id,
                    name: f.name,
                    description: f.description,
                    areas: f.areas.split(",").map((s) => s.trim()).filter(Boolean),
                    approx_distance_km: toNum(f.approx_distance_km),
                    delivery_fee: toNum(f.delivery_fee) ?? 0,
                    collection_fee: toNum(f.collection_fee) ?? 0,
                    min_rental_hours: toNum(f.min_rental_hours),
                    is_active: f.is_active,
                    sort_order: toNum(f.sort_order) ?? 0,
                  });
                  setErrors(res.ok ? {} : (res.fieldErrors ?? {}));
                  return res;
                },
                { onSuccess: onClose },
              )
            }
          >
            Save zone
          </SubmitButton>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ExtraDialog({ extra, onClose }: { extra: RentalExtra | null; onClose: () => void }) {
  const { pending, run } = useRunner();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [f, setF] = useState({
    name: extra?.name ?? "",
    description: extra?.description ?? "",
    price: numStr(extra?.price ?? 0),
    per_day: extra?.per_day ?? true,
    max_quantity: String(extra?.max_quantity ?? 1),
    is_active: extra?.is_active ?? true,
    sort_order: String(extra?.sort_order ?? 0),
  });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{extra ? "Edit extra" : "New extra"}</DialogTitle>
          <DialogDescription>Prices apply to new quotations only.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Name" htmlFor="e-name" error={errors.name} className="sm:col-span-2">
            <Input id="e-name" value={f.name} onChange={(e) => setF((p) => ({ ...p, name: e.target.value }))} placeholder="Extra helmet" />
          </Field>
          <Field label="Description" htmlFor="e-desc" className="sm:col-span-2">
            <Textarea id="e-desc" rows={2} value={f.description} onChange={(e) => setF((p) => ({ ...p, description: e.target.value }))} />
          </Field>
          <Field label="Price (₹)" htmlFor="e-price" error={errors.price}>
            <Input id="e-price" type="number" min={0} value={f.price} onChange={(e) => setF((p) => ({ ...p, price: e.target.value }))} />
          </Field>
          <Field label="Max quantity" htmlFor="e-max" error={errors.max_quantity}>
            <Input id="e-max" type="number" min={1} max={10} value={f.max_quantity} onChange={(e) => setF((p) => ({ ...p, max_quantity: e.target.value }))} />
          </Field>
          <Field label="Sort order" htmlFor="e-sort">
            <Input id="e-sort" type="number" min={0} value={f.sort_order} onChange={(e) => setF((p) => ({ ...p, sort_order: e.target.value }))} />
          </Field>
          <div className="flex flex-col justify-end gap-2 pb-1">
            <label className="flex items-center gap-2 text-sm">
              <Switch checked={f.per_day} onCheckedChange={(c) => setF((p) => ({ ...p, per_day: c }))} /> Charged per day
            </label>
            <label className="flex items-center gap-2 text-sm">
              <Switch checked={f.is_active} onCheckedChange={(c) => setF((p) => ({ ...p, is_active: c }))} /> Offered
            </label>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <SubmitButton
            pending={pending}
            onClick={() =>
              run(
                async () => {
                  const res = await saveExtra({
                    id: extra?.id,
                    name: f.name,
                    description: f.description,
                    price: toNum(f.price) ?? 0,
                    per_day: f.per_day,
                    max_quantity: toNum(f.max_quantity) ?? 1,
                    is_active: f.is_active,
                    sort_order: toNum(f.sort_order) ?? 0,
                  });
                  setErrors(res.ok ? {} : (res.fieldErrors ?? {}));
                  return res;
                },
                { onSuccess: onClose },
              )
            }
          >
            Save extra
          </SubmitButton>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
