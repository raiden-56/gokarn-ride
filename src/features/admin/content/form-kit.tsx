"use client";

// Small form building blocks shared by the admin content, staff and settings
// screens. Built on the project's Base UI primitives.

import { useId, useRef, useState, useTransition } from "react";
import { ArrowDown, ArrowUp, ImageUp, Loader2, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { uploadMedia } from "@/features/admin/media-actions";
import type { ActionResult } from "@/lib/action";
import { cn } from "@/lib/utils";

// ------------------------------------------------------------------ actions

/** Runs a server action inside a transition and toasts the result. */
export function useActionRunner() {
  const [pending, start] = useTransition();
  function run<T>(fn: () => Promise<ActionResult<T>>, opts: { onSuccess?: (data: T) => void; onError?: (res: { error: string; fieldErrors?: Record<string, string> }) => void; success?: string } = {}) {
    start(async () => {
      const res = await fn();
      if (res.ok) {
        toast.success(opts.success ?? res.message ?? "Saved.");
        opts.onSuccess?.(res.data);
      } else {
        toast.error(res.error);
        opts.onError?.(res);
      }
    });
  }
  return { pending, run };
}

// ------------------------------------------------------------------ fields

export function Field({
  label, hint, error, children, className, htmlFor, required,
}: { label: React.ReactNode; hint?: React.ReactNode; error?: string; children: React.ReactNode; className?: string; htmlFor?: string; required?: boolean }) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <Label htmlFor={htmlFor} className="text-[13px]">
        {label}
        {required && <span className="text-coral">*</span>}
      </Label>
      {children}
      {error ? <p className="text-xs text-destructive">{error}</p> : hint ? <p className="text-xs leading-relaxed text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

export function FormSection({ title, description, children, className }: { title: string; description?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-xl border bg-card", className)}>
      <div className="border-b px-4 py-3 sm:px-5">
        <h2 className="text-sm font-semibold">{title}</h2>
        {description && <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>}
      </div>
      <div className="grid gap-4 p-4 sm:grid-cols-2 sm:p-5">{children}</div>
    </section>
  );
}

export interface Option<T extends string> {
  value: T;
  label: React.ReactNode;
}

export function SimpleSelect<T extends string>({
  value, onChange, options, placeholder = "Select…", className, id, disabled, "aria-invalid": invalid,
}: { value: T | "" | null; onChange: (v: T) => void; options: Option<T>[]; placeholder?: string; className?: string; id?: string; disabled?: boolean; "aria-invalid"?: boolean }) {
  const items = Object.fromEntries(options.map((o) => [o.value, o.label]));
  return (
    <Select items={items} value={value || null} onValueChange={(v) => v != null && onChange(v as T)} disabled={disabled}>
      <SelectTrigger id={id} className={cn("w-full", className)} aria-invalid={invalid}>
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

export function SwitchRow({
  label, description, checked, onChange, disabled, className,
}: { label: React.ReactNode; description?: React.ReactNode; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean; className?: string }) {
  const id = useId();
  return (
    <div className={cn("flex items-start justify-between gap-4 rounded-lg border bg-background/60 px-3 py-2.5", className)}>
      <label htmlFor={id} className="space-y-0.5">
        <span className="block text-sm font-medium">{label}</span>
        {description && <span className="block text-xs leading-relaxed text-muted-foreground">{description}</span>}
      </label>
      <Switch id={id} checked={checked} onCheckedChange={(v) => onChange(v)} disabled={disabled} className="mt-0.5" />
    </div>
  );
}

/** "" -> null, otherwise Number. */
export function numOrNull(v: string): number | null {
  const t = v.trim();
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

// ------------------------------------------------------------------ list editor

export function StringListEditor({
  value, onChange, placeholder, addLabel = "Add item", max = 30, multiline,
}: { value: string[]; onChange: (v: string[]) => void; placeholder?: string; addLabel?: string; max?: number; multiline?: boolean }) {
  const set = (i: number, v: string) => onChange(value.map((x, idx) => (idx === i ? v : x)));
  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= value.length) return;
    const next = [...value];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };
  return (
    <div className="space-y-2">
      {value.map((item, i) => (
        <div key={i} className="flex items-start gap-1.5">
          {multiline ? (
            <textarea
              value={item}
              onChange={(e) => set(i, e.target.value)}
              placeholder={placeholder}
              rows={2}
              className="min-h-9 w-full flex-1 rounded-lg border border-input bg-transparent px-2.5 py-1.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30"
            />
          ) : (
            <Input value={item} onChange={(e) => set(i, e.target.value)} placeholder={placeholder} className="flex-1" />
          )}
          <Button type="button" variant="ghost" size="icon-sm" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move up">
            <ArrowUp />
          </Button>
          <Button type="button" variant="ghost" size="icon-sm" onClick={() => move(i, 1)} disabled={i === value.length - 1} aria-label="Move down">
            <ArrowDown />
          </Button>
          <Button type="button" variant="ghost" size="icon-sm" onClick={() => onChange(value.filter((_, idx) => idx !== i))} aria-label="Remove">
            <X />
          </Button>
        </div>
      ))}
      <Button type="button" variant="outline" size="sm" onClick={() => onChange([...value, ""])} disabled={value.length >= max}>
        <Plus /> {addLabel}
      </Button>
    </div>
  );
}

// ------------------------------------------------------------------ images

export interface UploadedImage {
  url: string;
  path: string;
  width?: number;
  height?: number;
}

function readImageSize(file: File): Promise<{ width?: number; height?: number }> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new window.Image();
    img.onload = () => {
      resolve({ width: img.naturalWidth, height: img.naturalHeight });
      URL.revokeObjectURL(url);
    };
    img.onerror = () => {
      resolve({});
      URL.revokeObjectURL(url);
    };
    img.src = url;
  });
}

/** Uploads a file to the public media bucket; returns url + path (+ natural size). */
export function useImageUpload(folder: string) {
  const [uploading, setUploading] = useState(false);
  async function upload(file: File): Promise<UploadedImage | null> {
    setUploading(true);
    try {
      const size = await readImageSize(file);
      const fd = new FormData();
      fd.set("file", file);
      fd.set("folder", folder);
      const res = await uploadMedia(fd);
      if (!res.ok) {
        toast.error(res.error);
        return null;
      }
      return { ...res.data, ...size };
    } finally {
      setUploading(false);
    }
  }
  return { upload, uploading };
}

export function UploadButton({ folder, onUploaded, label = "Upload image", size = "sm" }: { folder: string; onUploaded: (img: UploadedImage) => void; label?: string; size?: "sm" | "default" }) {
  const input = useRef<HTMLInputElement>(null);
  const { upload, uploading } = useImageUpload(folder);
  return (
    <>
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/avif"
        className="hidden"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          const img = await upload(file);
          if (img) {
            toast.success("Image uploaded.");
            onUploaded(img);
          }
        }}
      />
      <Button type="button" variant="outline" size={size} onClick={() => input.current?.click()} disabled={uploading}>
        {uploading ? <Loader2 className="animate-spin" /> : <ImageUp />} {uploading ? "Uploading…" : label}
      </Button>
    </>
  );
}

/** Image URL with upload button and preview. */
export function ImageField({
  value, onChange, folder, placeholder = "https://… or /images/…", onUploaded,
}: { value: string; onChange: (url: string) => void; folder: string; placeholder?: string; onUploaded?: (img: UploadedImage) => void }) {
  return (
    <div className="space-y-2">
      <div className="flex flex-col gap-2 sm:flex-row">
        <Input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className="flex-1" />
        <div className="flex gap-2">
          <UploadButton
            folder={folder}
            onUploaded={(img) => {
              onChange(img.url);
              onUploaded?.(img);
            }}
          />
          {value && (
            <Button type="button" variant="ghost" size="sm" onClick={() => onChange("")}>
              <Trash2 /> Clear
            </Button>
          )}
        </div>
      </div>
      {value ? <ImagePreview src={value} className="aspect-[16/9] w-full max-w-sm" /> : null}
    </div>
  );
}

export function ImagePreview({ src, alt = "", className }: { src: string | null | undefined; alt?: string; className?: string }) {
  const [broken, setBroken] = useState(false);
  if (!src || broken) {
    return (
      <div className={cn("flex items-center justify-center rounded-lg border border-dashed bg-muted/50 text-xs text-muted-foreground", className)}>
        {src ? "Image could not be loaded" : "No image"}
      </div>
    );
  }
  return (
    // Admin previews use a plain <img> so any URL the admin enters can be previewed.
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={alt} onError={() => setBroken(true)} className={cn("rounded-lg border object-cover", className)} loading="lazy" />
  );
}

// ------------------------------------------------------------------ confirm

export function ConfirmDialog({
  open, onOpenChange, title, description, confirmLabel = "Confirm", destructive = true, pending, onConfirm, children,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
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
      <DialogContent className="sm:max-w-md">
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
            {pending && <Loader2 className="animate-spin" />} {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** A button that asks for confirmation before running a server action. */
export function ConfirmActionButton<T>({
  action, title, description, confirmLabel = "Delete", children, variant = "ghost", size = "sm", destructive = true, onDone, className, disabled, "aria-label": ariaLabel,
}: {
  action: () => Promise<ActionResult<T>>;
  title: string;
  description?: React.ReactNode;
  confirmLabel?: string;
  children: React.ReactNode;
  variant?: "ghost" | "outline" | "destructive" | "default" | "secondary";
  size?: "sm" | "default" | "icon-sm" | "xs";
  destructive?: boolean;
  onDone?: (data: T) => void;
  className?: string;
  disabled?: boolean;
  "aria-label"?: string;
}) {
  const [open, setOpen] = useState(false);
  const { pending, run } = useActionRunner();
  return (
    <>
      <Button type="button" variant={variant} size={size} onClick={() => setOpen(true)} className={className} disabled={disabled} aria-label={ariaLabel}>
        {children}
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={title}
        description={description}
        confirmLabel={confirmLabel}
        destructive={destructive}
        pending={pending}
        onConfirm={() =>
          run(action, {
            onSuccess: (d) => {
              setOpen(false);
              onDone?.(d);
            },
          })
        }
      />
    </>
  );
}

// ------------------------------------------------------------------ misc

export function SaveBar({ pending, dirty = true, label = "Save changes", children }: { pending: boolean; dirty?: boolean; label?: string; children?: React.ReactNode }) {
  return (
    <div className="sticky bottom-0 z-10 -mx-4 flex items-center justify-end gap-2 border-t bg-background/90 px-4 py-3 backdrop-blur lg:-mx-8 lg:px-8">
      {children}
      <Button type="submit" disabled={pending || !dirty} size="lg" className="min-w-32">
        {pending && <Loader2 className="animate-spin" />} {label}
      </Button>
    </div>
  );
}
