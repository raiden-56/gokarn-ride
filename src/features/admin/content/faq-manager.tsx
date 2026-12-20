"use client";

import { useState } from "react";
import { CircleHelp, Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmptyState } from "@/components/shared/empty-state";
import { StatusBadge } from "@/components/shared/status-badge";
import type { Faq } from "@/types/db";
import { ConfirmActionButton, Field, SwitchRow, useActionRunner } from "./form-kit";
import { OrderedList } from "./ordered-list";
import { ActionSwitch } from "./publish-switch";
import { FAQ_CATEGORIES } from "./schemas";
import { reorderContent } from "./sightseeing-actions";
import { deleteFaq, saveFaq, setFaqPublished } from "./site-content-actions";

export function FaqManager({ faqs }: { faqs: Faq[] }) {
  const [editing, setEditing] = useState<Faq | "new" | null>(null);
  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground">Shown on the FAQ page and booking pages, in this order.</p>
        <Button onClick={() => setEditing("new")}>
          <Plus /> Add FAQ
        </Button>
      </div>
      <OrderedList
        items={faqs}
        onReorder={(ids) => reorderContent("faqs", ids)}
        empty={<EmptyState icon={CircleHelp} title="No FAQs yet" />}
        renderItem={(q, controls) => (
          <div className="flex items-start gap-3 p-3 sm:p-4">
            {controls}
            <div className="min-w-0 flex-1 space-y-1">
              <p className="font-medium">{q.question}</p>
              <p className="line-clamp-2 text-sm text-muted-foreground">{q.answer}</p>
              <StatusBadge tone="neutral" dot={false} className="capitalize">
                {q.category}
              </StatusBadge>
            </div>
            <div className="flex shrink-0 flex-col items-end gap-2 sm:flex-row sm:items-center">
              <ActionSwitch checked={q.is_published} action={(v) => setFaqPublished(q.id, v)} />
              <div className="flex">
                <Button variant="ghost" size="icon-sm" onClick={() => setEditing(q)} aria-label="Edit FAQ">
                  <Pencil />
                </Button>
                <ConfirmActionButton action={() => deleteFaq(q.id)} title="Delete this FAQ?" description={q.question} size="icon-sm" aria-label="Delete FAQ">
                  <Trash2 />
                </ConfirmActionButton>
              </div>
            </div>
          </div>
        )}
      />
      {editing && <FaqDialog faq={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

function FaqDialog({ faq, onClose }: { faq: Faq | null; onClose: () => void }) {
  const [f, setF] = useState({
    question: faq?.question ?? "",
    answer: faq?.answer ?? "",
    category: faq?.category ?? "general",
    is_published: faq?.is_published ?? true,
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const { pending, run } = useActionRunner();
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{faq ? "Edit FAQ" : "Add FAQ"}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <Field label="Question" required error={errors.question}>
            <Input value={f.question} onChange={(e) => setF({ ...f, question: e.target.value })} />
          </Field>
          <Field label="Answer" required error={errors.answer}>
            <Textarea value={f.answer} onChange={(e) => setF({ ...f, answer: e.target.value })} rows={5} />
          </Field>
          <Field label="Category" error={errors.category} hint="Groups questions on the FAQ page.">
            <Input value={f.category} onChange={(e) => setF({ ...f, category: e.target.value.toLowerCase() })} list="faq-categories" />
            <datalist id="faq-categories">
              {FAQ_CATEGORIES.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </Field>
          <SwitchRow label="Published" checked={f.is_published} onChange={(v) => setF({ ...f, is_published: v })} />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button disabled={pending} onClick={() => run(() => saveFaq(faq?.id ?? null, f), { onSuccess: onClose, onError: (r) => setErrors(r.fieldErrors ?? {}) })}>
            {pending && <Loader2 className="animate-spin" />} Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
