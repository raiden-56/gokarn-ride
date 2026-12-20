"use client";

import { useState } from "react";
import { Copy, Pencil, Plus, TicketPercent, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmptyState } from "@/components/shared/empty-state";
import { StatusBadge } from "@/components/shared/status-badge";
import { formatDate, formatINR } from "@/lib/format";
import { localDateKey } from "@/lib/time";
import { cn } from "@/lib/utils";
import type { CouponRow } from "@/types/db";
import { CheckList, ConfirmDialog, Field, numStr, SimpleSelect, SubmitButton, toNum, useRunner } from "@/features/admin/fleet/kit";
import { deleteCoupon, saveCoupon, setCouponActive } from "./actions";

type VehicleOpt = { id: string; name: string };

function couponState(c: CouponRow) {
  const now = new Date().toISOString();
  if (!c.is_active) return { label: "Paused", tone: "neutral" as const };
  if (c.valid_to && c.valid_to < now) return { label: "Expired", tone: "neutral" as const };
  if (c.valid_from && c.valid_from > now) return { label: "Scheduled", tone: "info" as const };
  if (c.usage_limit !== null && c.used_count >= c.usage_limit) return { label: "Used up", tone: "warning" as const };
  return { label: "Active", tone: "success" as const };
}

export function CouponsManager({ coupons, vehicles }: { coupons: CouponRow[]; vehicles: VehicleOpt[] }) {
  const { pending, run } = useRunner();
  const [editing, setEditing] = useState<CouponRow | "new" | null>(null);
  const [toDelete, setToDelete] = useState<CouponRow | null>(null);
  const vName = (id: string) => vehicles.find((v) => v.id === id)?.name ?? "Archived vehicle";

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button onClick={() => setEditing("new")}>
          <Plus /> New coupon
        </Button>
      </div>
      {coupons.length === 0 ? (
        <EmptyState icon={TicketPercent} title="No coupons yet" description="Create a code customers can enter for a discount on the rental amount." />
      ) : (
        <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {coupons.map((c) => {
            const st = couponState(c);
            const value = c.discount_type === "percent" ? `${Number(c.value)}% off` : `${formatINR(c.value)} off`;
            return (
              <li key={c.id} className={cn("flex flex-col rounded-xl border bg-card p-4", !c.is_active && "opacity-75")}>
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    className="group flex items-center gap-1.5 rounded-md border border-dashed border-primary/40 bg-primary/5 px-2 py-1 font-mono text-sm font-semibold tracking-wider text-primary"
                    onClick={() => navigator.clipboard?.writeText(c.code).then(() => toast.success("Code copied."))}
                    title="Copy code"
                  >
                    {c.code}
                    <Copy className="size-3 opacity-50 group-hover:opacity-100" />
                  </button>
                  <StatusBadge tone={st.tone}>{st.label}</StatusBadge>
                </div>
                <p className="mt-3 font-display text-xl font-semibold">
                  {value}
                  {c.max_discount ? <span className="ml-1 text-sm font-normal text-muted-foreground">(max {formatINR(c.max_discount)})</span> : null}
                </p>
                {c.description && <p className="text-sm text-muted-foreground">{c.description}</p>}
                <ul className="mt-2 space-y-0.5 text-xs text-muted-foreground">
                  {(c.min_amount || c.min_days) && (
                    <li>
                      {c.min_amount ? `Min. ${formatINR(c.min_amount)}` : ""}
                      {c.min_amount && c.min_days ? " · " : ""}
                      {c.min_days ? `${c.min_days}+ days` : ""}
                    </li>
                  )}
                  {(c.valid_from || c.valid_to) && (
                    <li>
                      {c.valid_from ? formatDate(c.valid_from) : "Now"} → {c.valid_to ? formatDate(c.valid_to) : "no end"}
                    </li>
                  )}
                  <li>
                    Used {c.used_count}
                    {c.usage_limit !== null ? ` of ${c.usage_limit}` : " times"}
                  </li>
                  <li className="truncate">{c.vehicle_ids?.length ? c.vehicle_ids.map(vName).join(", ") : "All vehicles"}</li>
                </ul>
                <div className="mt-auto flex items-center gap-2 border-t pt-3 mt-3">
                  <label className="flex items-center gap-2 text-xs">
                    <Switch size="sm" checked={c.is_active} disabled={pending} onCheckedChange={(v) => run(() => setCouponActive(c.id, v))} />
                    Active
                  </label>
                  <div className="ml-auto flex gap-1">
                    <Button size="icon-sm" variant="ghost" aria-label="Edit coupon" onClick={() => setEditing(c)}>
                      <Pencil />
                    </Button>
                    <Button size="icon-sm" variant="ghost" aria-label="Delete coupon" onClick={() => setToDelete(c)}>
                      <Trash2 className="text-destructive" />
                    </Button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {editing && <CouponDialog coupon={editing === "new" ? null : editing} vehicles={vehicles} onClose={() => setEditing(null)} />}
      <ConfirmDialog
        open={!!toDelete}
        onOpenChange={(o) => !o && setToDelete(null)}
        title={`Delete ${toDelete?.code ?? "coupon"}?`}
        description="This cannot be undone. Coupons that were already used can only be paused."
        confirmLabel="Delete coupon"
        pending={pending}
        onConfirm={() => toDelete && run(() => deleteCoupon(toDelete.id), { onSuccess: () => setToDelete(null) })}
      />
    </div>
  );
}

function CouponDialog({ coupon, vehicles, onClose }: { coupon: CouponRow | null; vehicles: VehicleOpt[]; onClose: () => void }) {
  const { pending, run } = useRunner();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [f, setF] = useState({
    code: coupon?.code ?? "",
    description: coupon?.description ?? "",
    discount_type: coupon?.discount_type ?? "percent",
    value: numStr(coupon?.value),
    max_discount: numStr(coupon?.max_discount),
    min_amount: numStr(coupon?.min_amount),
    min_days: numStr(coupon?.min_days),
    valid_from: coupon?.valid_from ? localDateKey(new Date(coupon.valid_from)) : "",
    valid_to: coupon?.valid_to ? localDateKey(new Date(coupon.valid_to)) : "",
    usage_limit: numStr(coupon?.usage_limit),
    vehicle_ids: coupon?.vehicle_ids ?? [],
    is_active: coupon?.is_active ?? true,
  });
  const bind = (k: "code" | "description" | "value" | "max_discount" | "min_amount" | "min_days" | "valid_from" | "valid_to" | "usage_limit") => ({
    id: `cp-${k}`,
    value: f[k],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setF((p) => ({ ...p, [k]: k === "code" ? e.target.value.toUpperCase() : e.target.value })),
    "aria-invalid": !!errors[k] || undefined,
  });

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{coupon ? `Edit ${coupon.code}` : "New coupon"}</DialogTitle>
          <DialogDescription>Coupons discount the rental amount only — never the security deposit.</DialogDescription>
        </DialogHeader>
        <div className="grid max-h-[62vh] gap-3 overflow-y-auto px-0.5 sm:grid-cols-2">
          <Field label="Code" htmlFor="cp-code" error={errors.code}>
            <Input {...bind("code")} className="font-mono uppercase" placeholder="MONSOON20" />
          </Field>
          <Field label="Discount type">
            <SimpleSelect
              value={f.discount_type}
              onChange={(v) => setF((p) => ({ ...p, discount_type: v as "percent" | "flat" }))}
              options={[
                { value: "percent", label: "Percentage" },
                { value: "flat", label: "Flat amount (₹)" },
              ]}
            />
          </Field>
          <Field label="Description" htmlFor="cp-description" className="sm:col-span-2" hint="Shown to the customer when the code is applied">
            <Input {...bind("description")} />
          </Field>
          <Field label={f.discount_type === "percent" ? "Discount (%)" : "Discount (₹)"} htmlFor="cp-value" error={errors.value}>
            <Input {...bind("value")} type="number" min={0} />
          </Field>
          {f.discount_type === "percent" ? (
            <Field label="Max discount (₹)" htmlFor="cp-max_discount" hint="Optional cap">
              <Input {...bind("max_discount")} type="number" min={0} />
            </Field>
          ) : (
            <span className="hidden sm:block" />
          )}
          <Field label="Minimum rental amount (₹)" htmlFor="cp-min_amount">
            <Input {...bind("min_amount")} type="number" min={0} />
          </Field>
          <Field label="Minimum days" htmlFor="cp-min_days">
            <Input {...bind("min_days")} type="number" min={1} />
          </Field>
          <Field label="Valid from" htmlFor="cp-valid_from">
            <Input {...bind("valid_from")} type="date" />
          </Field>
          <Field label="Valid until" htmlFor="cp-valid_to" error={errors.valid_to}>
            <Input {...bind("valid_to")} type="date" min={f.valid_from || undefined} />
          </Field>
          <Field label="Usage limit" htmlFor="cp-usage_limit" hint="Blank = unlimited">
            <Input {...bind("usage_limit")} type="number" min={1} />
          </Field>
          <Field label="Times used">
            <Input value={String(coupon?.used_count ?? 0)} readOnly disabled />
          </Field>
          <Field label="Only for these vehicles" hint={f.vehicle_ids.length ? undefined : "None selected = all vehicles"} className="sm:col-span-2">
            <CheckList options={vehicles.map((v) => ({ value: v.id, label: v.name }))} value={f.vehicle_ids} onChange={(v) => setF((p) => ({ ...p, vehicle_ids: v }))} />
          </Field>
          <label className="flex items-center gap-2 text-sm">
            <Switch checked={f.is_active} onCheckedChange={(c) => setF((p) => ({ ...p, is_active: c }))} /> Active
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
                  const res = await saveCoupon({
                    id: coupon?.id,
                    code: f.code,
                    description: f.description,
                    discount_type: f.discount_type,
                    value: toNum(f.value) ?? 0,
                    max_discount: toNum(f.max_discount),
                    min_amount: toNum(f.min_amount),
                    min_days: toNum(f.min_days),
                    valid_from: f.valid_from || null,
                    valid_to: f.valid_to || null,
                    usage_limit: toNum(f.usage_limit),
                    vehicle_ids: f.vehicle_ids,
                    is_active: f.is_active,
                  });
                  setErrors(res.ok ? {} : (res.fieldErrors ?? {}));
                  return res;
                },
                { onSuccess: onClose },
              )
            }
          >
            Save coupon
          </SubmitButton>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
