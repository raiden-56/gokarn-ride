"use client";

import { useState, useTransition } from "react";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, Loader2, Star } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { submitReview } from "@/features/booking/actions";
import { cn } from "@/lib/utils";

const RATING_WORDS = ["", "Poor", "Fair", "Good", "Very good", "Excellent"];

export function ReviewForm() {
  // prefilled from /reviews?ref=GK… (links from the booking tracker)
  const searchParams = useSearchParams();
  const [reference, setReference] = useState(() => (searchParams.get("ref") ?? "").slice(0, 20).toUpperCase());
  const [pending, start] = useTransition();
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [done, setDone] = useState(false);

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    if (!rating) {
      setErrors({ rating: "Choose a star rating" });
      return;
    }
    const payload = {
      reference: String(fd.get("reference") ?? ""),
      phone: String(fd.get("phone") ?? ""),
      rating,
      title: String(fd.get("title") ?? ""),
      body: String(fd.get("body") ?? ""),
      location: String(fd.get("location") ?? ""),
    };
    start(async () => {
      const res = await submitReview(payload);
      if (res.ok) {
        setErrors({});
        setDone(true);
        toast.success(res.message ?? "Thank you for your review!");
      } else {
        setErrors(res.fieldErrors ?? {});
        toast.error(res.error);
      }
    });
  }

  if (done) {
    return (
      <div className="flex flex-col items-start gap-3 rounded-[1.75rem] border bg-card p-6 sm:p-8" role="status">
        <CheckCircle2 className="size-8 text-primary" aria-hidden />
        <p className="font-display text-2xl">Thank you for riding with us.</p>
        <p className="text-muted-foreground">Your review has been received. It will appear on this page once our team has approved it.</p>
      </div>
    );
  }

  const shown = hover || rating;
  return (
    <form onSubmit={onSubmit} className="space-y-5 rounded-[1.75rem] border bg-card p-6 sm:p-8" noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="rv-ref">Booking reference</Label>
          <Input id="rv-ref" name="reference" value={reference} onChange={(e) => setReference(e.target.value)} placeholder="GK2612-AB3CD" required autoCapitalize="characters" className="h-11 uppercase" aria-invalid={!!errors.reference} />
          {errors.reference && <p className="text-xs text-destructive">{errors.reference}</p>}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="rv-phone">Mobile used for the booking</Label>
          <Input id="rv-phone" name="phone" type="tel" inputMode="tel" autoComplete="tel" required className="h-11" aria-invalid={!!errors.phone} />
          {errors.phone && <p className="text-xs text-destructive">{errors.phone}</p>}
        </div>
      </div>

      <fieldset>
        <legend className="text-sm font-medium">Your rating</legend>
        <div className="mt-2 flex items-center gap-3">
          <div className="flex" role="radiogroup" aria-label="Rating out of 5" onMouseLeave={() => setHover(0)}>
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={rating === n}
                aria-label={`${n} star${n > 1 ? "s" : ""} — ${RATING_WORDS[n]}`}
                tabIndex={rating === n || (rating === 0 && n === 1) ? 0 : -1}
                onMouseEnter={() => setHover(n)}
                onClick={() => setRating(n)}
                onKeyDown={(e) => {
                  if (e.key === "ArrowRight" || e.key === "ArrowUp") {
                    e.preventDefault();
                    setRating(Math.min(5, (rating || 0) + 1));
                  }
                  if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
                    e.preventDefault();
                    setRating(Math.max(1, (rating || 2) - 1));
                  }
                }}
                className="rounded-md p-1 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                <Star className={cn("size-7 transition-colors", n <= shown ? "fill-gold text-gold" : "text-muted-foreground/40")} aria-hidden />
              </button>
            ))}
          </div>
          <span className="text-sm text-muted-foreground" aria-live="polite">{RATING_WORDS[shown]}</span>
        </div>
        {errors.rating && <p className="mt-1 text-xs text-destructive">{errors.rating}</p>}
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="rv-title">Title <span className="font-normal text-muted-foreground">(optional)</span></Label>
          <Input id="rv-title" name="title" maxLength={120} className="h-11" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="rv-loc">Where are you from? <span className="font-normal text-muted-foreground">(optional)</span></Label>
          <Input id="rv-loc" name="location" maxLength={80} placeholder="e.g. Bengaluru" className="h-11" />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="rv-body">Your review</Label>
        <Textarea id="rv-body" name="body" required minLength={10} maxLength={1500} rows={5} placeholder="How was the scooter, the handover and your rides around Gokarna?" aria-invalid={!!errors.body} />
        {errors.body && <p className="text-xs text-destructive">{errors.body}</p>}
      </div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-muted-foreground">Only completed rentals can be reviewed. Reviews are published after approval.</p>
        <Button type="submit" disabled={pending} className="h-11 rounded-full px-6">
          {pending && <Loader2 className="size-4 animate-spin" />} Submit review
        </Button>
      </div>
    </form>
  );
}
