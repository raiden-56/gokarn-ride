"use client";

// Small client-side building blocks shared by the operations console.

import { useId, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { FileText, ImageIcon, Loader2, Paperclip, Upload, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { getPrivateFileUrl, uploadPrivateFile } from "@/features/admin/booking-actions";
import type { ActionResult } from "@/lib/action";
import { localDateKey, localMinutesOfDay, zonedDateTime } from "@/lib/time";
import { cn } from "@/lib/utils";
import type { Option } from "../types";

/** Runs a server action in a transition and toasts its result. */
export function useRunAction() {
  const [pending, start] = useTransition();
  const router = useRouter();
  function run<T>(fn: () => Promise<ActionResult<T>>, opts: { onSuccess?: (data: T) => void; onError?: (error: string) => void; success?: string | ((data: T) => string); quiet?: boolean } = {}) {
    start(async () => {
      const res = await fn();
      if (res.ok) {
        const msg = typeof opts.success === "function" ? opts.success(res.data) : opts.success ?? res.message;
        if (!opts.quiet) toast.success(msg ?? "Done");
        opts.onSuccess?.(res.data);
        router.refresh();
      } else {
        toast.error(res.error);
        opts.onError?.(res.error);
      }
    });
  }
  return { pending, run };
}

export function Field({ label, htmlFor, hint, error, children, className }: { label: React.ReactNode; htmlFor?: string; hint?: React.ReactNode; error?: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <Label htmlFor={htmlFor} className="text-xs font-medium text-foreground/80">
        {label}
      </Label>
      {children}
      {hint && !error && <p className="text-xs text-muted-foreground">{hint}</p>}
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}

/** Base UI Select with label rendering from an options list. "" means "nothing selected". */
export function OpsSelect({
  value,
  onValueChange,
  options,
  placeholder = "Select…",
  className,
  size,
  disabled,
  id,
  ariaLabel,
}: {
  value: string;
  onValueChange: (v: string) => void;
  options: Option[];
  placeholder?: string;
  className?: string;
  size?: "sm" | "default";
  disabled?: boolean;
  id?: string;
  ariaLabel?: string;
}) {
  return (
    <Select value={value === "" ? null : value} onValueChange={(v) => onValueChange((v as string | null) ?? "")} items={options} disabled={disabled}>
      <SelectTrigger id={id} className={cn("w-full bg-background", className)} size={size} aria-label={ariaLabel}>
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

/**
 * Dialog with a trigger button and a confirm footer. `onConfirm` returns true
 * to close the dialog (e.g. when the action succeeded).
 */
export function ActionDialog({
  trigger,
  triggerVariant = "outline",
  triggerSize = "sm",
  triggerClassName,
  title,
  description,
  children,
  confirmLabel = "Confirm",
  destructive,
  pending,
  onConfirm,
  open: openProp,
  onOpenChange,
  wide,
  disabled,
  confirmDisabled,
}: {
  trigger?: React.ReactNode;
  triggerVariant?: "default" | "outline" | "secondary" | "ghost" | "destructive" | "link";
  triggerSize?: "default" | "sm" | "xs" | "lg";
  triggerClassName?: string;
  title: string;
  description?: React.ReactNode;
  children?: React.ReactNode;
  confirmLabel?: string;
  destructive?: boolean;
  pending?: boolean;
  onConfirm: () => void | Promise<void>;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  wide?: boolean;
  disabled?: boolean;
  confirmDisabled?: boolean;
}) {
  const [inner, setInner] = useState(false);
  const open = openProp ?? inner;
  const setOpen = onOpenChange ?? setInner;
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {trigger && (
        <DialogTrigger disabled={disabled} render={<Button variant={triggerVariant} size={triggerSize} className={triggerClassName} />}>
          {trigger}
        </DialogTrigger>
      )}
      <DialogContent className={cn("max-h-[90dvh] overflow-y-auto", wide ? "sm:max-w-2xl" : "sm:max-w-md")}>
        <DialogHeader>
          <DialogTitle className="font-display text-lg">{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void onConfirm();
          }}
        >
          {children}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant={destructive ? "destructive" : "default"} disabled={pending || confirmDisabled}>
              {pending && <Loader2 className="size-4 animate-spin" />}
              {confirmLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Confirm dialog that requires a written reason (min 3 chars). */
export function ReasonDialog({
  trigger,
  triggerVariant = "outline",
  triggerSize = "sm",
  title,
  description,
  confirmLabel,
  destructive = true,
  placeholder = "Reason (shared in the audit trail)",
  onSubmit,
  minLength = 3,
  optional,
}: {
  trigger: React.ReactNode;
  triggerVariant?: "default" | "outline" | "secondary" | "ghost" | "destructive";
  triggerSize?: "default" | "sm" | "xs";
  title: string;
  description?: React.ReactNode;
  confirmLabel: string;
  destructive?: boolean;
  placeholder?: string;
  onSubmit: (reason: string) => Promise<ActionResult<unknown>>;
  minLength?: number;
  optional?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const { pending, run } = useRunAction();
  const id = useId();
  const tooShort = !optional && reason.trim().length < minLength;
  return (
    <ActionDialog
      open={open}
      onOpenChange={setOpen}
      trigger={trigger}
      triggerVariant={triggerVariant}
      triggerSize={triggerSize}
      title={title}
      description={description}
      confirmLabel={confirmLabel}
      destructive={destructive}
      pending={pending}
      confirmDisabled={tooShort}
      onConfirm={() =>
        run(() => onSubmit(reason.trim()), {
          onSuccess: () => {
            setOpen(false);
            setReason("");
          },
        })
      }
    >
      <Field label={optional ? "Note (optional)" : "Reason"} htmlFor={id}>
        <Textarea id={id} value={reason} onChange={(e) => setReason(e.target.value)} placeholder={placeholder} rows={3} required={!optional} />
      </Field>
    </ActionDialog>
  );
}

/** Opens a private storage file through a short-lived signed URL. */
export function PrivateFileLink({ path, label, className }: { path: string; label?: string; className?: string }) {
  const [busy, setBusy] = useState(false);
  const isPdf = path.toLowerCase().endsWith(".pdf");
  return (
    <button
      type="button"
      className={cn("inline-flex items-center gap-1 text-xs font-medium text-primary underline-offset-4 hover:underline disabled:opacity-60", className)}
      disabled={busy}
      onClick={async () => {
        const w = window.open("about:blank", "_blank");
        setBusy(true);
        const res = await getPrivateFileUrl(path);
        setBusy(false);
        if (res.ok && w) w.location.href = res.data;
        else {
          w?.close();
          toast.error(res.ok ? "Could not open the file." : res.error);
        }
      }}
    >
      {busy ? <Loader2 className="size-3 animate-spin" /> : isPdf ? <FileText className="size-3" /> : <ImageIcon className="size-3" />}
      {label ?? (isPdf ? "View PDF" : "View photo")}
    </button>
  );
}

/** Uploads one or more files to the private bucket and reports their storage paths. */
export function PrivateUploader({
  folder,
  paths,
  onChange,
  multiple = true,
  max = 12,
  label = "Add photos",
  accept = "image/jpeg,image/png,image/webp,image/heic,application/pdf",
}: {
  folder: string;
  paths: string[];
  onChange: (paths: string[]) => void;
  multiple?: boolean;
  max?: number;
  label?: string;
  accept?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(0);
  async function handle(files: FileList | null) {
    if (!files || files.length === 0) return;
    const list = Array.from(files).slice(0, Math.max(0, max - paths.length));
    let next = multiple ? [...paths] : [];
    setUploading(list.length);
    for (const file of list) {
      const fd = new FormData();
      fd.set("file", file);
      fd.set("folder", folder);
      const res = await uploadPrivateFile(fd);
      if (res.ok) next = multiple ? [...next, res.data.path] : [res.data.path];
      else toast.error(`${file.name}: ${res.error}`);
      setUploading((n) => n - 1);
    }
    onChange(next);
    if (inputRef.current) inputRef.current.value = "";
  }
  return (
    <div className="space-y-2">
      <input ref={inputRef} type="file" accept={accept} multiple={multiple} className="sr-only" onChange={(e) => handle(e.target.files)} tabIndex={-1} />
      <Button type="button" variant="outline" size="sm" disabled={uploading > 0 || paths.length >= max} onClick={() => inputRef.current?.click()}>
        {uploading > 0 ? <Loader2 className="size-3.5 animate-spin" /> : multiple ? <Upload className="size-3.5" /> : <Paperclip className="size-3.5" />}
        {uploading > 0 ? `Uploading ${uploading}…` : label}
      </Button>
      {paths.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {paths.map((p, i) => (
            <li key={p} className="inline-flex items-center gap-1.5 rounded-md border bg-muted/50 py-0.5 pr-1 pl-2 text-xs">
              <PrivateFileLink path={p} label={`File ${i + 1}`} />
              <button type="button" aria-label="Remove file" className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground" onClick={() => onChange(paths.filter((x) => x !== p))}>
                <X className="size-3" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Current business-time value for an <input type="datetime-local">. */
export function nowLocalInput(): string {
  const now = new Date();
  const mins = localMinutesOfDay(now);
  return `${localDateKey(now)}T${String(Math.floor(mins / 60)).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`;
}

/** Business-time "YYYY-MM-DDTHH:mm" for an ISO instant. */
export function isoToLocalInput(iso: string): string {
  const d = new Date(iso);
  const mins = localMinutesOfDay(d);
  return `${localDateKey(d)}T${String(Math.floor(mins / 60)).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`;
}

/** datetime-local value (business time) -> ISO string. */
export function localInputToIso(v: string): string {
  return zonedDateTime(v.slice(0, 10), v.slice(11, 16)).toISOString();
}

export function NumberInputValue(v: string): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}
