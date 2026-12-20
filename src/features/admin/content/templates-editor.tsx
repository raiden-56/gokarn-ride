"use client";

import { useMemo, useRef, useState } from "react";
import { AlertTriangle, Loader2, MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { StatusBadge } from "@/components/shared/status-badge";
import { formatRelative } from "@/lib/format";
import { cn } from "@/lib/utils";
import { renderTemplate, type TemplateVars } from "@/features/whatsapp/templates";
import type { WhatsappTemplate } from "@/types/db";
import { Field, SwitchRow, useActionRunner } from "./form-kit";
import { saveWhatsappTemplate } from "./site-content-actions";

export const TEMPLATE_PLACEHOLDERS: { key: string; label: string }[] = [
  { key: "customer_name", label: "Customer name" },
  { key: "reference", label: "Booking reference" },
  { key: "vehicle", label: "Vehicle" },
  { key: "pickup", label: "Pickup date & time" },
  { key: "return", label: "Return date & time" },
  { key: "pickup_method", label: "Shop pickup / delivery" },
  { key: "total", label: "Rental total" },
  { key: "advance", label: "Advance required" },
  { key: "deposit", label: "Security deposit" },
  { key: "balance", label: "Balance due" },
  { key: "hold_expires", label: "Hold expires at" },
  { key: "business_name", label: "Business name" },
  { key: "business_phone", label: "Business phone" },
  { key: "shop_address", label: "Shop address" },
  { key: "shop_map", label: "Shop map link" },
  { key: "upi_id", label: "UPI ID" },
  { key: "tracking_url", label: "Booking tracking link" },
  { key: "delivery_address", label: "Delivery address" },
  { key: "refund_amount", label: "Deposit refund amount" },
  { key: "new_return", label: "New return time (extension)" },
  { key: "extension_amount", label: "Extension amount" },
];
const KNOWN = new Set(TEMPLATE_PLACEHOLDERS.map((p) => p.key));

/** WhatsApp-style formatting for the preview: *bold*, _italic_. */
function WhatsAppText({ text }: { text: string }) {
  const parts = text.split(/(\*[^*\n]+\*|_[^_\n]+_)/g);
  return (
    <>
      {parts.map((p, i) =>
        p.startsWith("*") && p.endsWith("*") && p.length > 2 ? (
          <strong key={i}>{p.slice(1, -1)}</strong>
        ) : p.startsWith("_") && p.endsWith("_") && p.length > 2 ? (
          <em key={i}>{p.slice(1, -1)}</em>
        ) : (
          <span key={i}>{p}</span>
        ),
      )}
    </>
  );
}

export function TemplatesEditor({ templates, sampleVars }: { templates: WhatsappTemplate[]; sampleVars: TemplateVars }) {
  const [activeId, setActiveId] = useState(templates[0]?.id ?? null);
  const active = templates.find((t) => t.id === activeId) ?? null;
  return (
    <div className="grid gap-4 lg:grid-cols-[17rem_1fr]">
      <ul className="flex gap-2 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible lg:pb-0" aria-label="Templates">
        {templates.map((t) => (
          <li key={t.id} className="shrink-0">
            <button
              type="button"
              onClick={() => setActiveId(t.id)}
              className={cn(
                "w-56 rounded-lg border px-3 py-2 text-left transition-colors lg:w-full",
                t.id === activeId ? "border-primary bg-primary/[0.06]" : "bg-card hover:bg-muted",
              )}
            >
              <span className="flex items-center justify-between gap-2">
                <span className="truncate text-sm font-medium">{t.name}</span>
                {!t.is_active && <StatusBadge tone="neutral" dot={false}>Off</StatusBadge>}
              </span>
              <span className="mt-0.5 block truncate text-xs text-muted-foreground">{t.key}</span>
            </button>
          </li>
        ))}
      </ul>
      {active ? <TemplateForm key={active.id} template={active} sampleVars={sampleVars} /> : <p className="text-sm text-muted-foreground">No templates.</p>}
    </div>
  );
}

function TemplateForm({ template, sampleVars }: { template: WhatsappTemplate; sampleVars: TemplateVars }) {
  const [f, setF] = useState({ name: template.name, body: template.body, description: template.description, is_active: template.is_active });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const ref = useRef<HTMLTextAreaElement>(null);
  const { pending, run } = useActionRunner();
  const dirty = f.name !== template.name || f.body !== template.body || f.description !== template.description || f.is_active !== template.is_active;
  const preview = useMemo(() => renderTemplate(f.body, sampleVars), [f.body, sampleVars]);
  const unknown = useMemo(() => [...new Set([...f.body.matchAll(/\{\{\s*(\w+)\s*\}\}/g)].map((m) => m[1]).filter((k) => !KNOWN.has(k)))], [f.body]);

  function insert(key: string) {
    const el = ref.current;
    const token = `{{${key}}}`;
    if (!el) return setF((s) => ({ ...s, body: s.body + token }));
    const start = el.selectionStart ?? f.body.length;
    const end = el.selectionEnd ?? start;
    const body = f.body.slice(0, start) + token + f.body.slice(end);
    setF((s) => ({ ...s, body }));
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + token.length, start + token.length);
    });
  }

  return (
    <div className="grid gap-4 xl:grid-cols-[1fr_20rem]">
      <form
        className="space-y-4 rounded-xl border bg-card p-4 sm:p-5"
        onSubmit={(e) => {
          e.preventDefault();
          run(() => saveWhatsappTemplate(template.id, f), { onError: (r) => setErrors(r.fieldErrors ?? {}) });
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Name" required error={errors.name}>
            <Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
          </Field>
          <Field label="Key" hint="Used by the system — cannot be changed.">
            <Input value={template.key} disabled />
          </Field>
        </div>
        <Field label="When to use it">
          <Input value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
        </Field>
        <Field label="Message" required error={errors.body} hint="Use *bold* and _italic_ like in WhatsApp. Click a placeholder below to insert it at the cursor.">
          <Textarea ref={ref} value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} rows={12} className="font-mono text-[13px] leading-relaxed" />
        </Field>
        {unknown.length > 0 && (
          <p className="flex items-start gap-2 rounded-lg border border-amber-300/60 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
            <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
            Unknown placeholder{unknown.length > 1 ? "s" : ""} {unknown.map((k) => `{{${k}}}`).join(", ")} will be left blank.
          </p>
        )}
        <div>
          <p className="mb-2 text-xs font-medium text-muted-foreground">Placeholders</p>
          <div className="flex flex-wrap gap-1.5">
            {TEMPLATE_PLACEHOLDERS.map((p) => (
              <button
                key={p.key}
                type="button"
                title={p.label}
                onClick={() => insert(p.key)}
                className="rounded-md border bg-background px-1.5 py-0.5 font-mono text-[11px] hover:border-primary hover:text-primary"
              >
                {`{{${p.key}}}`}
              </button>
            ))}
          </div>
        </div>
        <SwitchRow label="Active" description="Inactive templates are hidden from the WhatsApp buttons on bookings." checked={f.is_active} onChange={(v) => setF({ ...f, is_active: v })} />
        <div className="flex items-center justify-between gap-2 border-t pt-4">
          <p className="text-xs text-muted-foreground">Last updated {formatRelative(template.updated_at)}</p>
          <div className="flex gap-2">
            {dirty && (
              <Button type="button" variant="ghost" onClick={() => setF({ name: template.name, body: template.body, description: template.description, is_active: template.is_active })}>
                Discard
              </Button>
            )}
            <Button type="submit" disabled={pending || !dirty}>
              {pending && <Loader2 className="animate-spin" />} Save template
            </Button>
          </div>
        </div>
      </form>
      <aside className="space-y-2">
        <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          <MessageCircle className="size-3.5" /> Live preview (sample booking)
        </p>
        <div className="rounded-xl bg-[#e7dfd4] p-3 dark:bg-[#1b2420]">
          <div className="ml-auto max-w-[95%] rounded-lg rounded-tr-none bg-[#d9fdd3] px-3 py-2 text-[13px] leading-relaxed whitespace-pre-wrap text-[#111b21] shadow-sm dark:bg-[#005c4b] dark:text-[#e9edef]">
            <WhatsAppText text={preview} />
          </div>
        </div>
        <p className="text-xs text-muted-foreground">Opening a WhatsApp link never counts as “sent” — staff send the message themselves in WhatsApp.</p>
      </aside>
    </div>
  );
}
