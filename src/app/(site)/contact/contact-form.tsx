"use client";

import { useState, useTransition } from "react";
import { CheckCircle2, Loader2, Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { submitEnquiry } from "@/features/booking/actions";

const TYPES = [
  { value: "general", label: "General question" },
  { value: "availability", label: "Availability for my dates" },
  { value: "delivery", label: "Hotel delivery" },
  { value: "feedback", label: "Feedback" },
] as const;

export function ContactForm({ whatsappUrl }: { whatsappUrl?: string }) {
  const [pending, start] = useTransition();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [sent, setSent] = useState(false);

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    const payload = Object.fromEntries(["type", "name", "phone", "email", "subject", "message", "website"].map((k) => [k, String(fd.get(k) ?? "")]));
    start(async () => {
      const res = await submitEnquiry(payload);
      if (res.ok) {
        setErrors({});
        setSent(true);
        form.reset();
        toast.success(res.message ?? "Message sent");
      } else {
        setErrors(res.fieldErrors ?? {});
        toast.error(res.error);
      }
    });
  }

  if (sent) {
    return (
      <div role="status" className="flex flex-col items-start gap-3 rounded-[1.75rem] border bg-card p-6 sm:p-8">
        <CheckCircle2 className="size-8 text-primary" aria-hidden />
        <p className="font-display text-2xl">Thanks — your message is with us.</p>
        <p className="text-muted-foreground">We usually reply within a few hours during opening times. For anything urgent, WhatsApp or call us.</p>
        <div className="flex flex-wrap gap-3 pt-2">
          <Button variant="outline" className="h-10 rounded-full px-5" onClick={() => setSent(false)}>Send another message</Button>
          {whatsappUrl && (
            <a href={whatsappUrl} target="_blank" rel="noreferrer" className="inline-flex h-10 items-center rounded-full px-5 text-sm font-semibold text-primary hover:underline">
              Open WhatsApp
            </a>
          )}
        </div>
      </div>
    );
  }

  const err = (k: string) => (errors[k] ? <p className="text-xs text-destructive">{errors[k]}</p> : null);
  return (
    <form onSubmit={onSubmit} noValidate className="relative space-y-5 rounded-[1.75rem] border bg-card p-6 sm:p-8" aria-label="Enquiry form">
      {/* honeypot */}
      <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label htmlFor="ct-website">Website</label>
        <input id="ct-website" name="website" type="text" tabIndex={-1} autoComplete="off" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="ct-name">Your name</Label>
          <Input id="ct-name" name="name" required autoComplete="name" className="h-11" aria-invalid={!!errors.name} />
          {err("name")}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="ct-phone">Mobile (WhatsApp)</Label>
          <Input id="ct-phone" name="phone" type="tel" inputMode="tel" required autoComplete="tel" className="h-11" aria-invalid={!!errors.phone} />
          {err("phone")}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="ct-email">Email <span className="font-normal text-muted-foreground">(optional)</span></Label>
          <Input id="ct-email" name="email" type="email" autoComplete="email" className="h-11" aria-invalid={!!errors.email} />
          {err("email")}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="ct-type">Topic</Label>
          <select
            id="ct-type"
            name="type"
            defaultValue="general"
            className="h-11 w-full rounded-lg border border-input bg-transparent px-2.5 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm dark:bg-input/30"
          >
            {TYPES.map((t) => (
              <option key={t.value} value={t.value}>{t.label}</option>
            ))}
          </select>
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="ct-subject">Subject <span className="font-normal text-muted-foreground">(optional)</span></Label>
        <Input id="ct-subject" name="subject" maxLength={150} className="h-11" />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="ct-message">Message</Label>
        <Textarea id="ct-message" name="message" required rows={5} maxLength={2000} placeholder="Your dates, number of riders, where you're staying…" aria-invalid={!!errors.message} />
        {err("message")}
      </div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-muted-foreground">We use your details only to reply to this message.</p>
        <Button type="submit" disabled={pending} className="h-11 rounded-full px-6">
          {pending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />} Send message
        </Button>
      </div>
    </form>
  );
}
