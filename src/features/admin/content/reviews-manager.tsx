"use client";

import { useState } from "react";
import { BadgeCheck, Loader2, MessageSquareQuote, Pencil, Plus, Star, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { StatusBadge } from "@/components/shared/status-badge";
import { EmptyState } from "@/components/shared/empty-state";
import { formatDate } from "@/lib/format";
import { todayKey } from "@/lib/time";
import { cn } from "@/lib/utils";
import type { Review } from "@/types/db";
import { ConfirmActionButton, Field, ImageField, ImagePreview, SimpleSelect, SwitchRow, useActionRunner } from "./form-kit";
import { ActionSwitch } from "./publish-switch";
import { REVIEW_SOURCE_LABEL } from "./schemas";
import { addReview, deleteReview, setReviewPublished, setReviewVerified, updateReview } from "./review-actions";

export type ReviewRow = Review & { vehicle_name?: string | null };
type VehicleOpt = { id: string; name: string };
const NO_VEHICLE = "__none__";

export function Stars({ rating, className }: { rating: number; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-0.5 text-gold", className)} aria-label={`${rating} out of 5`}>
      {Array.from({ length: 5 }).map((_, i) => (
        <Star key={i} className={cn("size-3.5", i < rating ? "fill-current" : "opacity-30")} />
      ))}
    </span>
  );
}

export function ReviewsManager({ reviews, vehicles }: { reviews: ReviewRow[]; vehicles: VehicleOpt[] }) {
  const [editing, setEditing] = useState<ReviewRow | null>(null);
  const [adding, setAdding] = useState(false);
  return (
    <>
      <div className="mb-4 flex justify-end">
        <Button onClick={() => setAdding(true)}>
          <Plus /> Add review
        </Button>
      </div>
      {reviews.length === 0 ? (
        <EmptyState
          icon={MessageSquareQuote}
          title="No reviews here"
          description="Reviews submitted on the website appear here for moderation. You can also add genuine reviews you received on Google, WhatsApp or in person."
        />
      ) : (
        <ul className="grid gap-3 lg:grid-cols-2">
          {reviews.map((r) => (
            <ReviewCard key={r.id} review={r} onEdit={() => setEditing(r)} />
          ))}
        </ul>
      )}
      {adding && <ReviewDialog mode="add" vehicles={vehicles} onClose={() => setAdding(false)} />}
      {editing && <ReviewDialog mode="edit" review={editing} vehicles={vehicles} onClose={() => setEditing(null)} />}
    </>
  );
}

function ReviewCard({ review: r, onEdit }: { review: ReviewRow; onEdit: () => void }) {
  const { pending, run } = useActionRunner();
  return (
    <li className={cn("flex flex-col rounded-xl border bg-card", !r.is_published && "border-amber-300/70")}>
      <div className="flex gap-3 p-4">
        {r.image_url && <ImagePreview src={r.image_url} alt="" className="size-16 shrink-0" />}
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <Stars rating={r.rating} />
            {!r.is_published && <StatusBadge tone="warning">Awaiting moderation</StatusBadge>}
            {r.is_verified && (
              <StatusBadge tone="success" dot={false}>
                <BadgeCheck className="size-3" /> Verified customer
              </StatusBadge>
            )}
          </div>
          {r.title && <p className="font-medium">{r.title}</p>}
          <p className="text-sm leading-relaxed whitespace-pre-line text-foreground/85">{r.body}</p>
          <p className="text-xs text-muted-foreground">
            <span className="font-medium text-foreground">{r.customer_name}</span>
            {r.location && ` · ${r.location}`} · {REVIEW_SOURCE_LABEL[r.source]} · {formatDate(r.submitted_at)}
            {r.vehicle_name && ` · ${r.vehicle_name}`}
          </p>
        </div>
      </div>
      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t px-4 py-2.5">
        <ActionSwitch checked={r.is_published} action={(v) => setReviewPublished(r.id, v)} label="Published" offLabel="Not published" />
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="sm" disabled={pending} onClick={() => run(() => setReviewVerified(r.id, !r.is_verified))}>
            {pending ? <Loader2 className="animate-spin" /> : <BadgeCheck />} {r.is_verified ? "Unverify" : "Mark verified"}
          </Button>
          <Button variant="ghost" size="icon-sm" onClick={onEdit} aria-label="Edit review">
            <Pencil />
          </Button>
          <ConfirmActionButton action={() => deleteReview(r.id)} title="Delete this review?" description="It is removed permanently. To hide it, unpublish it instead." size="icon-sm" aria-label="Delete review">
            <Trash2 />
          </ConfirmActionButton>
        </div>
      </div>
    </li>
  );
}

function ReviewDialog({ mode, review, vehicles, onClose }: { mode: "add" | "edit"; review?: ReviewRow; vehicles: VehicleOpt[]; onClose: () => void }) {
  const [f, setF] = useState({
    customer_name: review?.customer_name ?? "",
    location: review?.location ?? "",
    rating: review?.rating ?? 5,
    title: review?.title ?? "",
    body: review?.body ?? "",
    image_url: review?.image_url ?? "",
    vehicle_id: review?.vehicle_id ?? null,
    source: "google" as "google" | "whatsapp" | "in_person",
    submitted_at: todayKey(),
    is_verified: false,
    is_published: true,
    genuine: false,
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const { pending, run } = useActionRunner();
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((s) => ({ ...s, [k]: v }));

  function save() {
    setErrors({});
    const base = {
      customer_name: f.customer_name,
      location: f.location,
      rating: f.rating,
      title: f.title,
      body: f.body,
      image_url: f.image_url,
      vehicle_id: f.vehicle_id,
    };
    if (mode === "edit" && review) {
      run(() => updateReview(review.id, base), { onSuccess: onClose, onError: (r) => setErrors(r.fieldErrors ?? {}) });
    } else {
      run(
        () =>
          addReview({
            ...base,
            source: f.source,
            submitted_at: f.submitted_at,
            is_verified: f.is_verified,
            is_published: f.is_published,
            genuine: f.genuine as true,
          }),
        { onSuccess: onClose, onError: (r) => setErrors(r.fieldErrors ?? {}) },
      );
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{mode === "add" ? "Add a review received offline" : "Edit review"}</DialogTitle>
          <DialogDescription>
            {mode === "add"
              ? "Only add real reviews a customer actually gave you — copy their words exactly. Never write or invent reviews."
              : "Correct typos or formatting only. Do not change the meaning of what the customer wrote."}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Customer name" required error={errors.customer_name}>
            <Input value={f.customer_name} onChange={(e) => set("customer_name", e.target.value)} />
          </Field>
          <Field label="From (city / country)">
            <Input value={f.location} onChange={(e) => set("location", e.target.value)} placeholder="Bengaluru" />
          </Field>
          <Field label="Rating" required>
            <div className="flex gap-1" role="radiogroup" aria-label="Rating">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  role="radio"
                  aria-checked={f.rating === n}
                  aria-label={`${n} star${n > 1 ? "s" : ""}`}
                  onClick={() => set("rating", n)}
                  className="rounded p-0.5 text-gold outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Star className={cn("size-6", n <= f.rating ? "fill-current" : "opacity-30")} />
                </button>
              ))}
            </div>
          </Field>
          <Field label="Vehicle rented">
            <SimpleSelect<string>
              value={f.vehicle_id ?? NO_VEHICLE}
              onChange={(v) => set("vehicle_id", v === NO_VEHICLE ? null : v)}
              options={[{ value: NO_VEHICLE, label: "Not specified" }, ...vehicles.map((v) => ({ value: v.id, label: v.name }))]}
            />
          </Field>
          {mode === "add" && (
            <>
              <Field label="Where was it given?" required>
                <SimpleSelect<"google" | "whatsapp" | "in_person">
                  value={f.source}
                  onChange={(v) => set("source", v)}
                  options={[
                    { value: "google", label: "Google review" },
                    { value: "whatsapp", label: "WhatsApp message" },
                    { value: "in_person", label: "In person (written feedback)" },
                  ]}
                />
              </Field>
              <Field label="Date given" required error={errors.submitted_at}>
                <Input type="date" value={f.submitted_at} max={todayKey()} onChange={(e) => set("submitted_at", e.target.value)} />
              </Field>
            </>
          )}
          <Field label="Title" className="sm:col-span-2">
            <Input value={f.title} onChange={(e) => set("title", e.target.value)} placeholder="Optional" />
          </Field>
          <Field label="Review" required className="sm:col-span-2" error={errors.body}>
            <Textarea value={f.body} onChange={(e) => set("body", e.target.value)} rows={5} />
          </Field>
          <Field label="Photo (optional)" className="sm:col-span-2" hint="Only with the customer's permission." error={errors.image_url}>
            <ImageField value={f.image_url} onChange={(v) => set("image_url", v)} folder="reviews" />
          </Field>
          {mode === "add" && (
            <>
              <SwitchRow label="Verified customer" description="They rented from you (you can match a booking)." checked={f.is_verified} onChange={(v) => set("is_verified", v)} />
              <SwitchRow label="Publish now" description="Show on the website immediately." checked={f.is_published} onChange={(v) => set("is_published", v)} />
              <label className="flex items-start gap-3 rounded-lg border border-primary/30 bg-primary/[0.04] p-3 text-sm sm:col-span-2">
                <Checkbox checked={f.genuine} onCheckedChange={(v) => set("genuine", v)} className="mt-0.5" />
                <span>
                  <span className="font-medium">This is a genuine review from a real customer.</span>
                  <span className="block text-xs text-muted-foreground">Publishing fake or edited reviews is misleading to customers and may be illegal.</span>
                  {errors.genuine && <span className="block text-xs text-destructive">{errors.genuine}</span>}
                </span>
              </label>
            </>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button onClick={save} disabled={pending || (mode === "add" && !f.genuine)}>
            {pending && <Loader2 className="animate-spin" />} {mode === "add" ? "Add review" : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
