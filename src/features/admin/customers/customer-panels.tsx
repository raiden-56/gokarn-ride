"use client";

import { useRef, useState } from "react";
import { BadgeCheck, Ban, Eye, FileText, Loader2, Pencil, Trash2, Upload, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Panel } from "@/components/admin/page-header";
import { VerificationBadge } from "@/components/shared/booking-status-badge";
import { formatDate, formatDateTime } from "@/lib/format";
import type { Customer, RentalDocument, VerificationStatus } from "@/types/db";
import { getPrivateFileUrl, uploadPrivateFile } from "@/features/admin/booking-actions";
import { ConfirmDialog, Field, SimpleSelect, SubmitButton, useRunner } from "@/features/admin/fleet/kit";
import { addCustomerDocument, deleteCustomerDocument, saveAdminNotes, setBlocked, setDocumentVerified, setVerification, updateCustomer } from "./actions";

export function CustomerStatusPanel({ customer, verifiedByName }: { customer: Customer; verifiedByName: string | null }) {
  const { pending, run } = useRunner();
  const [confirmBlock, setConfirmBlock] = useState(false);
  const setStatus = (s: VerificationStatus) => run(() => setVerification(customer.id, s));
  return (
    <Panel title="Verification & access">
      <div className="space-y-4 text-sm">
        <div className="flex items-center justify-between gap-2">
          <VerificationBadge status={customer.verification_status} />
          {customer.verified_at && (
            <span className="text-right text-xs text-muted-foreground">
              {formatDateTime(customer.verified_at)}
              {verifiedByName ? ` · ${verifiedByName}` : ""}
            </span>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {customer.verification_status !== "verified" && (
            <Button size="sm" disabled={pending} onClick={() => setStatus("verified")}>
              <BadgeCheck /> Mark verified
            </Button>
          )}
          {customer.verification_status !== "rejected" && (
            <Button size="sm" variant="outline" disabled={pending} onClick={() => setStatus("rejected")}>
              <XCircle /> Reject
            </Button>
          )}
          {customer.verification_status !== "pending" && (
            <Button size="sm" variant="ghost" disabled={pending} onClick={() => setStatus("pending")}>
              Reset to pending
            </Button>
          )}
        </div>
        <label className="flex items-center justify-between gap-3 rounded-lg border p-3">
          <span>
            <span className="flex items-center gap-1.5 font-medium">
              <Ban className="size-4 text-destructive" /> Blocked
            </span>
            <span className="block text-xs text-muted-foreground">Blocked customers cannot submit new booking requests.</span>
          </span>
          <Switch
            checked={customer.is_blocked}
            disabled={pending}
            onCheckedChange={(c) => (c ? setConfirmBlock(true) : run(() => setBlocked(customer.id, false)))}
          />
        </label>
      </div>
      <ConfirmDialog
        open={confirmBlock}
        onOpenChange={setConfirmBlock}
        title={`Block ${customer.full_name}?`}
        description="They won't be able to request new bookings with this phone number. Existing bookings are not changed."
        confirmLabel="Block customer"
        pending={pending}
        onConfirm={() => run(() => setBlocked(customer.id, true), { onSuccess: () => setConfirmBlock(false) })}
      />
    </Panel>
  );
}

export function CustomerEditButton({ customer }: { customer: Customer }) {
  const [open, setOpen] = useState(false);
  const { pending, run } = useRunner();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [f, setF] = useState({ full_name: customer.full_name, phone: customer.phone, email: customer.email ?? "", city: customer.city ?? "" });
  const bind = (k: keyof typeof f) => ({
    id: `c-${k}`,
    value: f[k],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setF((p) => ({ ...p, [k]: e.target.value })),
    "aria-invalid": !!errors[k] || undefined,
  });
  return (
    <>
      <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
        <Pencil /> Edit
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit customer</DialogTitle>
            <DialogDescription>Existing bookings keep the contact details captured when they were made.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3">
            <Field label="Full name" htmlFor="c-full_name" error={errors.full_name}>
              <Input {...bind("full_name")} />
            </Field>
            <Field label="Mobile number" htmlFor="c-phone" error={errors.phone} hint="10-digit Indian number or full international number">
              <Input {...bind("phone")} inputMode="tel" />
            </Field>
            <Field label="Email" htmlFor="c-email" error={errors.email}>
              <Input {...bind("email")} type="email" />
            </Field>
            <Field label="City" htmlFor="c-city">
              <Input {...bind("city")} />
            </Field>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <SubmitButton
              pending={pending}
              onClick={() =>
                run(
                  async () => {
                    const res = await updateCustomer(customer.id, f);
                    setErrors(res.ok ? {} : (res.fieldErrors ?? {}));
                    return res;
                  },
                  { onSuccess: () => setOpen(false) },
                )
              }
            >
              Save
            </SubmitButton>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function CustomerNotes({ customerId, notes }: { customerId: string; notes: string }) {
  const [value, setValue] = useState(notes);
  const { pending, run } = useRunner();
  return (
    <Panel title="Internal notes" description="Only visible to admins.">
      <Textarea rows={4} value={value} onChange={(e) => setValue(e.target.value)} placeholder="Preferences, past issues, deposit history…" />
      <div className="mt-2 flex justify-end">
        <SubmitButton size="sm" pending={pending} disabled={value === notes} onClick={() => run(() => saveAdminNotes(customerId, value))}>
          Save notes
        </SubmitButton>
      </div>
    </Panel>
  );
}

const DOC_TYPES = [
  { value: "id_proof", label: "ID proof" },
  { value: "driving_licence", label: "Driving licence" },
  { value: "rental_agreement", label: "Rental agreement" },
  { value: "other", label: "Other" },
];
const docLabel = (t: string) => DOC_TYPES.find((d) => d.value === t)?.label ?? t.replace(/_/g, " ");

export function CustomerDocuments({ customerId, documents }: { customerId: string; documents: RentalDocument[] }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [docType, setDocType] = useState("id_proof");
  const [uploading, setUploading] = useState(false);
  const [opening, setOpening] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<RentalDocument | null>(null);
  const { pending, run } = useRunner();

  async function onFile(file: File | undefined) {
    if (!file) return;
    setUploading(true);
    const fd = new FormData();
    fd.append("file", file);
    fd.append("folder", `documents/${customerId}`);
    const up = await uploadPrivateFile(fd);
    if (!up.ok) {
      toast.error(up.error);
    } else {
      const saved = await addCustomerDocument(customerId, up.data.path, file.name, docType as "id_proof");
      if (saved.ok) toast.success(`${docLabel(docType)} uploaded.`);
      else toast.error(saved.error);
    }
    setUploading(false);
    if (inputRef.current) inputRef.current.value = "";
  }

  async function view(doc: RentalDocument) {
    setOpening(doc.id);
    const res = await getPrivateFileUrl(doc.storage_path);
    setOpening(null);
    if (res.ok) window.open(res.data, "_blank", "noopener,noreferrer");
    else toast.error(res.error);
  }

  return (
    <Panel title="Documents" description="Stored privately. Links expire after 5 minutes.">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <SimpleSelect className="w-44" size="sm" value={docType} onChange={setDocType} options={DOC_TYPES} />
        <input
          ref={inputRef}
          type="file"
          className="sr-only"
          accept="image/jpeg,image/png,image/webp,image/heic,application/pdf"
          onChange={(e) => onFile(e.target.files?.[0])}
          aria-label="Upload document"
        />
        <Button size="sm" variant="outline" disabled={uploading} onClick={() => inputRef.current?.click()}>
          {uploading ? <Loader2 className="animate-spin" /> : <Upload />} Upload
        </Button>
      </div>
      {documents.length === 0 ? (
        <p className="text-sm text-muted-foreground">No documents uploaded yet.</p>
      ) : (
        <ul className="divide-y rounded-lg border">
          {documents.map((d) => (
            <li key={d.id} className="flex items-center gap-2 p-2.5 text-sm">
              <FileText className="size-4 shrink-0 text-muted-foreground" />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{docLabel(d.doc_type)}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {d.file_name || "file"} · {formatDate(d.created_at)}
                  {d.booking_id ? " · from a booking" : ""}
                </p>
              </div>
              <label className="flex items-center gap-1.5 text-xs" title="Original document checked">
                <Switch size="sm" checked={d.verified} disabled={pending} onCheckedChange={(c) => run(() => setDocumentVerified(d.id, c))} />
                Checked
              </label>
              <Button size="icon-sm" variant="ghost" aria-label="View document" disabled={opening === d.id} onClick={() => view(d)}>
                {opening === d.id ? <Loader2 className="animate-spin" /> : <Eye />}
              </Button>
              <Button size="icon-sm" variant="ghost" aria-label="Delete document" onClick={() => setToDelete(d)}>
                <Trash2 className="text-destructive" />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <ConfirmDialog
        open={!!toDelete}
        onOpenChange={(o) => !o && setToDelete(null)}
        title="Delete this document?"
        description="The file is permanently removed from private storage. This cannot be undone."
        confirmLabel="Delete document"
        pending={pending}
        onConfirm={() => toDelete && run(() => deleteCustomerDocument(toDelete.id), { onSuccess: () => setToDelete(null) })}
      />
    </Panel>
  );
}
