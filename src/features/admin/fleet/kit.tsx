"use client";

// Small form/UI helpers shared by the admin business-configuration screens
// (fleet, pricing, customers, coupons, enquiries).

import * as React from "react";
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import type { ActionResult } from "@/lib/action";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

/** Runs a server action inside a transition and shows a friendly toast. */
export function useRunner() {
  const [pending, start] = useTransition();
  const router = useRouter();
  function run<T>(
    fn: () => Promise<ActionResult<T>>,
    opts: { success?: string | false; onSuccess?: (data: T) => void; refresh?: boolean } = {},
  ) {
    start(async () => {
      const res = await fn();
      if (res.ok) {
        if (opts.success !== false) toast.success(opts.success ?? res.message ?? "Saved");
        opts.onSuccess?.(res.data);
        if (opts.refresh) router.refresh();
      } else {
        toast.error(res.error);
      }
    });
  }
  return { pending, run };
}

export function Field({
  label,
  htmlFor,
  hint,
  error,
  className,
  children,
}: {
  label: React.ReactNode;
  htmlFor?: string;
  hint?: React.ReactNode;
  error?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <Label htmlFor={htmlFor} className="text-xs font-medium text-foreground/80">
        {label}
      </Label>
      {children}
      {error ? <p className="text-xs text-destructive">{error}</p> : hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

export interface Option {
  value: string;
  label: React.ReactNode;
}

/** Base UI Select with labels resolved from the options list. */
export function SimpleSelect({
  value,
  onChange,
  options,
  placeholder = "Select…",
  className,
  disabled,
  id,
  size,
}: {
  value: string;
  onChange: (value: string) => void;
  options: Option[];
  placeholder?: string;
  className?: string;
  disabled?: boolean;
  id?: string;
  size?: "sm" | "default";
}) {
  return (
    <Select
      value={value || null}
      onValueChange={(v) => onChange((v as string | null) ?? "")}
      items={options.map((o) => ({ value: o.value, label: o.label }))}
      disabled={disabled}
    >
      <SelectTrigger id={id} size={size} className={cn("w-full", className)}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** Confirmation dialog for destructive or irreversible actions. */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = "Confirm",
  destructive = true,
  pending,
  onConfirm,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: React.ReactNode;
  confirmLabel?: string;
  destructive?: boolean;
  pending?: boolean;
  onConfirm: () => void;
  children?: React.ReactNode;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        {children}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
            Cancel
          </Button>
          <Button variant={destructive ? "destructive" : "default"} onClick={onConfirm} disabled={pending}>
            {pending && <Loader2 className="animate-spin" />}
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function SubmitButton({ pending, children, className, disabled, ...rest }: React.ComponentProps<typeof Button> & { pending?: boolean }) {
  return (
    <Button disabled={pending || disabled} className={className} {...rest}>
      {pending && <Loader2 className="animate-spin" />}
      {children}
    </Button>
  );
}

/** "" -> null, otherwise a number (NaN -> null). */
export function toNum(v: string | number | null | undefined): number | null {
  if (v === null || v === undefined) return null;
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  const t = v.trim();
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

export const numStr = (v: number | null | undefined) => (v === null || v === undefined ? "" : String(v));

export const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** Toggle chips for days of the week (0 = Sunday). */
export function WeekdayPicker({ value, onChange, disabled }: { value: number[]; onChange: (v: number[]) => void; disabled?: boolean }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {WEEKDAYS.map((d, i) => {
        const on = value.includes(i);
        return (
          <button
            key={d}
            type="button"
            disabled={disabled}
            aria-pressed={on}
            onClick={() => onChange(on ? value.filter((x) => x !== i) : [...value, i].sort())}
            className={cn(
              "h-8 min-w-11 rounded-lg border px-2 text-xs font-medium transition-colors disabled:opacity-50",
              on ? "border-primary bg-primary text-primary-foreground" : "bg-background hover:bg-muted",
            )}
          >
            {d}
          </button>
        );
      })}
    </div>
  );
}

/** Checkbox list used for vehicle multi-selects. */
export function CheckList({
  options,
  value,
  onChange,
  className,
}: {
  options: { value: string; label: React.ReactNode; hint?: React.ReactNode }[];
  value: string[];
  onChange: (v: string[]) => void;
  className?: string;
}) {
  return (
    <div className={cn("grid gap-1.5 sm:grid-cols-2", className)}>
      {options.map((o) => {
        const on = value.includes(o.value);
        return (
          <label
            key={o.value}
            className={cn(
              "flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-2 text-sm transition-colors",
              on ? "border-primary/50 bg-primary/5" : "hover:bg-muted/60",
            )}
          >
            <input
              type="checkbox"
              className="size-4 accent-[var(--color-primary)]"
              checked={on}
              onChange={() => onChange(on ? value.filter((x) => x !== o.value) : [...value, o.value])}
            />
            <span className="min-w-0 flex-1 truncate">{o.label}</span>
            {o.hint && <span className="shrink-0 text-xs text-muted-foreground">{o.hint}</span>}
          </label>
        );
      })}
    </div>
  );
}

/** Notice used on pricing screens: changes never touch existing bookings. */
export function FutureOnlyNote({ className }: { className?: string }) {
  return (
    <p className={cn("rounded-lg border border-gold/40 bg-gold/10 px-3 py-2 text-xs text-foreground/80", className)}>
      Changes apply to <strong>new quotations only</strong>. Existing bookings keep the price snapshot they were quoted.
    </p>
  );
}
