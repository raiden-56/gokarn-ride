"use client";

import { useState } from "react";
import {
  Compass, HardHat, LifeBuoy, Loader2, MapPin, MousePointerClick, Pencil, Plus, Receipt, ShieldCheck, Trash2, Wrench, type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmptyState } from "@/components/shared/empty-state";
import { StatusBadge } from "@/components/shared/status-badge";
import { cn } from "@/lib/utils";
import type { TrustPoint } from "@/types/db";
import { ConfirmActionButton, ConfirmDialog, Field, SwitchRow, useActionRunner } from "./form-kit";
import { OrderedList } from "./ordered-list";
import { TRUST_ICONS, type TrustIcon } from "./schemas";
import { reorderContent } from "./sightseeing-actions";
import { deleteTrustPoint, saveTrustPoint, setTrustPublished } from "./site-content-actions";

export const TRUST_ICON_COMPONENTS: Record<TrustIcon, LucideIcon> = {
  wrench: Wrench,
  receipt: Receipt,
  "mouse-pointer-click": MousePointerClick,
  "hard-hat": HardHat,
  "map-pin": MapPin,
  compass: Compass,
  "life-buoy": LifeBuoy,
  "shield-check": ShieldCheck,
};

export type TrustRow = TrustPoint & { verified_by_name?: string | null };

function ConfirmClaim({ checked, onChange, error }: { checked: boolean; onChange: (v: boolean) => void; error?: string }) {
  return (
    <label className="flex items-start gap-3 rounded-lg border border-primary/30 bg-primary/[0.04] p-3 text-sm">
      <Checkbox checked={checked} onCheckedChange={(v) => onChange(v)} className="mt-0.5" />
      <span>
        <span className="font-medium">I confirm this claim is true and verified.</span>
        <span className="block text-xs text-muted-foreground">Only publish promises the business actually keeps today. Your name is recorded as the verifier.</span>
        {error && <span className="block text-xs text-destructive">{error}</span>}
      </span>
    </label>
  );
}

export function TrustManager({ points }: { points: TrustRow[] }) {
  const [editing, setEditing] = useState<TrustRow | "new" | null>(null);
  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground">“Why choose us” points on the home page. Only verified, true claims may be published.</p>
        <Button onClick={() => setEditing("new")}>
          <Plus /> Add point
        </Button>
      </div>
      <OrderedList
        items={points}
        onReorder={(ids) => reorderContent("trust_points", ids)}
        empty={<EmptyState icon={ShieldCheck} title="No points yet" />}
        renderItem={(p, controls) => {
          const Icon = TRUST_ICON_COMPONENTS[p.icon as TrustIcon] ?? ShieldCheck;
          return (
            <div className="flex items-start gap-3 p-3 sm:p-4">
              {controls}
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Icon className="size-4" />
              </span>
              <div className="min-w-0 flex-1 space-y-1">
                <p className="font-medium">{p.title}</p>
                {p.description && <p className="text-sm text-muted-foreground">{p.description}</p>}
                {p.is_published && p.verified_by_name && <p className="text-xs text-muted-foreground">Verified by {p.verified_by_name}</p>}
                {p.is_published && !p.verified_by_name && <StatusBadge tone="warning">Not yet verified by an admin</StatusBadge>}
              </div>
              <div className="flex shrink-0 flex-col items-end gap-2 sm:flex-row sm:items-center">
                <TrustPublishSwitch point={p} />
                <div className="flex">
                  <Button variant="ghost" size="icon-sm" onClick={() => setEditing(p)} aria-label="Edit">
                    <Pencil />
                  </Button>
                  <ConfirmActionButton action={() => deleteTrustPoint(p.id)} title="Delete this point?" description={p.title} size="icon-sm" aria-label="Delete">
                    <Trash2 />
                  </ConfirmActionButton>
                </div>
              </div>
            </div>
          );
        }}
      />
      {editing && <TrustDialog point={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

function TrustPublishSwitch({ point }: { point: TrustRow }) {
  const [asking, setAsking] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const { pending, run } = useActionRunner();
  return (
    <span className="inline-flex items-center gap-2">
      <Switch
        checked={point.is_published}
        disabled={pending}
        aria-label="Published"
        onCheckedChange={(v) => {
          if (v) {
            setConfirmed(false);
            setAsking(true);
          } else run(() => setTrustPublished(point.id, false, false));
        }}
      />
      <span className="text-xs text-muted-foreground">{point.is_published ? "Published" : "Hidden"}</span>
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        title={`Publish “${point.title}”?`}
        description="This claim will be shown to every customer on the home page."
        confirmLabel="Publish"
        destructive={false}
        pending={pending}
        onConfirm={() => run(() => setTrustPublished(point.id, true, confirmed), { onSuccess: () => setAsking(false) })}
      >
        <ConfirmClaim checked={confirmed} onChange={setConfirmed} />
      </ConfirmDialog>
    </span>
  );
}

function TrustDialog({ point, onClose }: { point: TrustRow | null; onClose: () => void }) {
  const [f, setF] = useState({
    title: point?.title ?? "",
    description: point?.description ?? "",
    icon: ((TRUST_ICONS as readonly string[]).includes(point?.icon ?? "") ? point!.icon : "shield-check") as TrustIcon,
    is_published: point?.is_published ?? false,
    confirmed: false,
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const { pending, run } = useActionRunner();
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{point ? "Edit point" : "Add point"}</DialogTitle>
          <DialogDescription>Keep it short and specific. Avoid claims you cannot prove (e.g. “best”, “cheapest”).</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <Field label="Title" required error={errors.title}>
            <Input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
          </Field>
          <Field label="Description">
            <Textarea value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} rows={3} />
          </Field>
          <Field label="Icon">
            <div className="grid grid-cols-4 gap-2 sm:grid-cols-8" role="radiogroup" aria-label="Icon">
              {TRUST_ICONS.map((name) => {
                const Icon = TRUST_ICON_COMPONENTS[name];
                const on = f.icon === name;
                return (
                  <button
                    key={name}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    title={name}
                    aria-label={name}
                    onClick={() => setF({ ...f, icon: name })}
                    className={cn(
                      "flex aspect-square items-center justify-center rounded-lg border transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      on ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted",
                    )}
                  >
                    <Icon className="size-4" />
                  </button>
                );
              })}
            </div>
          </Field>
          <SwitchRow label="Published" description="Requires confirming the claim is true." checked={f.is_published} onChange={(v) => setF({ ...f, is_published: v })} />
          {f.is_published && <ConfirmClaim checked={f.confirmed} onChange={(v) => setF({ ...f, confirmed: v })} error={errors.confirmed} />}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button
            disabled={pending || (f.is_published && !f.confirmed)}
            onClick={() => run(() => saveTrustPoint(point?.id ?? null, f), { onSuccess: onClose, onError: (r) => setErrors(r.fieldErrors ?? {}) })}
          >
            {pending && <Loader2 className="animate-spin" />} Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
