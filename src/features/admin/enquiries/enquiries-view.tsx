"use client";

import Link from "next/link";
import { useState } from "react";
import { ExternalLink, Mail, MessageCircle, Phone } from "lucide-react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { StatusBadge } from "@/components/shared/status-badge";
import { formatDateTime, formatPhone, formatRelative } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Enquiry, EnquiryStatus } from "@/types/db";
import { ENQUIRY_STATUS, ENQUIRY_TYPE } from "./meta";
import { whatsappLink } from "@/features/whatsapp/templates";
import { Field, SimpleSelect, SubmitButton, useRunner } from "@/features/admin/fleet/kit";
import { logEnquiryWhatsApp, updateEnquiry } from "./actions";

export type EnquiryRow = Enquiry & { booking_reference: string | null; handled_by_name: string | null };

export function EnquiriesView({ enquiries, canEdit, businessName }: { enquiries: EnquiryRow[]; canEdit: boolean; businessName: string }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const open = enquiries.find((e) => e.id === openId) ?? null;

  return (
    <>
      <ul className="divide-y overflow-hidden rounded-xl border bg-card">
        {enquiries.map((e) => (
          <li key={e.id}>
            <button
              type="button"
              onClick={() => setOpenId(e.id)}
              className={cn("flex w-full flex-col gap-1.5 px-4 py-3 text-left transition-colors hover:bg-muted/50 sm:flex-row sm:items-center sm:gap-4", e.status === "new" && "bg-primary/[0.03]")}
            >
              <div className="flex items-center gap-2 sm:w-44 sm:shrink-0">
                {e.status === "new" && <span className="size-2 shrink-0 rounded-full bg-primary" aria-label="Unread" />}
                <span className="truncate font-medium">{e.name}</span>
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm">
                  {e.subject ? <span className="font-medium">{e.subject} · </span> : null}
                  <span className="text-muted-foreground">{e.message}</span>
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2 text-xs">
                <span className="rounded-md bg-muted px-1.5 py-0.5 text-muted-foreground">{ENQUIRY_TYPE[e.type]}</span>
                <StatusBadge tone={ENQUIRY_STATUS[e.status].tone}>{ENQUIRY_STATUS[e.status].label}</StatusBadge>
                <span className="w-20 text-right text-muted-foreground" title={formatDateTime(e.created_at)}>
                  {formatRelative(e.created_at)}
                </span>
              </div>
            </button>
          </li>
        ))}
      </ul>
      <Sheet open={!!open} onOpenChange={(o) => !o && setOpenId(null)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-md data-[side=right]:sm:max-w-md">
          {open && <EnquiryDetail key={open.id} e={open} canEdit={canEdit} businessName={businessName} onDone={() => setOpenId(null)} />}
        </SheetContent>
      </Sheet>
    </>
  );
}

function EnquiryDetail({ e, canEdit, businessName, onDone }: { e: EnquiryRow; canEdit: boolean; businessName: string; onDone: () => void }) {
  const [status, setStatus] = useState<EnquiryStatus>(e.status);
  const [notes, setNotes] = useState(e.admin_notes);
  const { pending, run } = useRunner();
  const firstName = e.name.split(" ")[0];
  const greeting = `Hi ${firstName}, thank you for contacting ${businessName}. `;
  const dirty = status !== e.status || notes !== e.admin_notes;

  async function openWhatsApp() {
    window.open(whatsappLink(e.phone, greeting), "_blank", "noopener,noreferrer");
    const res = await logEnquiryWhatsApp(e.id, greeting);
    if (res.ok) toast.info("WhatsApp opened. Update the status once you've replied.");
  }

  return (
    <>
      <SheetHeader className="border-b">
        <SheetTitle className="font-display text-xl">{e.name}</SheetTitle>
        <SheetDescription>
          {ENQUIRY_TYPE[e.type]} enquiry · {formatDateTime(e.created_at)}
        </SheetDescription>
      </SheetHeader>
      <div className="space-y-5 px-4">
        <div className="space-y-2 text-sm">
          <a href={`tel:+${e.phone.replace(/\D/g, "")}`} className="flex items-center gap-2 hover:text-primary">
            <Phone className="size-4 text-muted-foreground" /> {formatPhone(e.phone.replace(/\D/g, ""))}
          </a>
          {e.email && (
            <a href={`mailto:${e.email}`} className="flex items-center gap-2 hover:text-primary">
              <Mail className="size-4 text-muted-foreground" /> {e.email}
            </a>
          )}
          {e.booking_id && (
            <Link href={`/admin/bookings/${e.booking_id}`} className="flex items-center gap-2 text-primary hover:underline">
              <ExternalLink className="size-4" /> Booking {e.booking_reference ?? ""}
            </Link>
          )}
        </div>

        <div className="rounded-xl border bg-muted/30 p-3">
          {e.subject && <p className="mb-1 font-medium">{e.subject}</p>}
          <p className="text-sm whitespace-pre-wrap">{e.message}</p>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <Button onClick={openWhatsApp}>
            <MessageCircle /> Reply on WhatsApp
          </Button>
          <a href={`tel:+${e.phone.replace(/\D/g, "")}`} className={buttonVariants({ variant: "outline" })}>
            <Phone /> Call
          </a>
        </div>
        <p className="-mt-3 text-xs text-muted-foreground">Opening WhatsApp is logged as “link opened”, not as a sent message.</p>

        {canEdit ? (
          <div className="space-y-3 border-t pt-4">
            <Field label="Status">
              <SimpleSelect
                value={status}
                onChange={(v) => setStatus(v as EnquiryStatus)}
                options={Object.entries(ENQUIRY_STATUS).map(([value, s]) => ({ value, label: s.label }))}
              />
            </Field>
            <Field label="Admin notes" htmlFor="enq-notes">
              <Textarea id="enq-notes" rows={4} value={notes} onChange={(ev) => setNotes(ev.target.value)} placeholder="What was agreed, follow-ups…" />
            </Field>
            {e.handled_by_name && <p className="text-xs text-muted-foreground">Last handled by {e.handled_by_name}</p>}
          </div>
        ) : (
          <div className="space-y-1 border-t pt-4 text-sm">
            <StatusBadge tone={ENQUIRY_STATUS[e.status].tone}>{ENQUIRY_STATUS[e.status].label}</StatusBadge>
            {e.admin_notes && <p className="text-muted-foreground whitespace-pre-wrap">{e.admin_notes}</p>}
            <p className="text-xs text-muted-foreground">Only admins can change the status.</p>
          </div>
        )}
      </div>
      {canEdit && (
        <SheetFooter className="border-t">
          <SubmitButton pending={pending} disabled={!dirty} onClick={() => run(() => updateEnquiry(e.id, { status, admin_notes: notes }), { onSuccess: onDone })}>
            Save
          </SubmitButton>
        </SheetFooter>
      )}
    </>
  );
}
