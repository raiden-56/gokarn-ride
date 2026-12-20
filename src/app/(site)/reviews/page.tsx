import type { Metadata } from "next";
import { Suspense } from "react";
import { BadgeCheck, MessageSquareQuote, Star } from "lucide-react";
import { getPublishedReviews } from "@/features/site/queries";
import { EmptyState } from "@/components/shared/empty-state";
import { Reveal } from "@/components/site/motion";
import { PageIntro, RentCta } from "@/features/explore/editorial";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ReviewForm } from "./review-form";

export const revalidate = 60;

export const metadata: Metadata = {
  title: "Rider reviews — scooter rental in Gokarna",
  description: "Genuine, approved reviews from riders who rented a scooter with Gokarna Ride. Completed a rental? Leave your review.",
  alternates: { canonical: "/reviews" },
  openGraph: { title: "Rider reviews · Gokarna Ride", url: "/reviews" },
};

function Stars({ value, className }: { value: number; className?: string }) {
  return (
    <span className={cn("inline-flex gap-0.5", className)} role="img" aria-label={`${value.toFixed(1)} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => {
        const fill = Math.max(0, Math.min(1, value - n + 1));
        return (
          <span key={n} className="relative inline-block size-4" aria-hidden>
            <Star className="absolute inset-0 size-4 text-muted-foreground/30" />
            <span className="absolute inset-0 overflow-hidden" style={{ width: `${fill * 100}%` }}>
              <Star className="size-4 fill-gold text-gold" />
            </span>
          </span>
        );
      })}
    </span>
  );
}

export default async function ReviewsPage() {
  const reviews = await getPublishedReviews();
  const avg = reviews.length ? reviews.reduce((s, r) => s + Number(r.rating), 0) / reviews.length : 0;

  return (
    <>
      <PageIntro eyebrow="Reviews" title="What our riders say" lead="Every review here comes from a real rental and is checked by our team before it's published. We never post made-up ratings." />

      <section className="container-page pb-16">
        {reviews.length === 0 ? (
          <EmptyState
            icon={MessageSquareQuote}
            title="Reviews from our riders will appear here"
            description="We've only just opened bookings online. Once riders complete their rentals and share their experience, their approved reviews will be shown on this page."
            className="py-16"
          />
        ) : (
          <>
            <Reveal>
              <div className="mb-10 flex flex-wrap items-end gap-x-6 gap-y-2 border-b pb-8">
                <p className="font-display text-6xl leading-none font-medium tabular">{avg.toFixed(1)}</p>
                <div>
                  <Stars value={avg} />
                  <p className="mt-1 text-sm text-muted-foreground">
                    Average from {reviews.length} published review{reviews.length === 1 ? "" : "s"}
                  </p>
                </div>
              </div>
            </Reveal>
            <ul className="columns-1 gap-6 md:columns-2 lg:columns-3 [&>li]:mb-6">
              {reviews.map((r, i) => (
                <Reveal as="li" key={r.id} delay={(i % 3) * 0.06} className="break-inside-avoid">
                  <article className="rounded-[1.75rem] border bg-card p-6">
                    <Stars value={Number(r.rating)} />
                    {r.title && <h3 className="mt-4 font-display text-xl leading-snug">{r.title}</h3>}
                    <p className="mt-3 text-pretty whitespace-pre-line text-muted-foreground">{r.body}</p>
                    <footer className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t pt-4 text-sm">
                      <span>
                        <span className="font-semibold">{r.customer_name}</span>
                        {r.location && <span className="text-muted-foreground"> · {r.location}</span>}
                      </span>
                      <span className="flex items-center gap-2 text-xs text-muted-foreground">
                        {r.is_verified && (
                          <span className="inline-flex items-center gap-1 text-primary">
                            <BadgeCheck className="size-3.5" aria-hidden /> Verified rental
                          </span>
                        )}
                        {formatDate(r.submitted_at)}
                      </span>
                    </footer>
                  </article>
                </Reveal>
              ))}
            </ul>
          </>
        )}
      </section>

      <section id="leave-a-review" className="scroll-mt-24 border-t bg-card/50 py-16 sm:py-24">
        <div className="container-page grid gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16">
          <div>
            <p className="eyebrow">Leave a review</p>
            <h2 className="mt-3 font-display text-3xl font-medium text-balance sm:text-4xl">Rode with us? Tell the next traveller.</h2>
            <p className="mt-4 text-muted-foreground">
              Enter your booking reference and the mobile number you booked with. You can review once your rental is marked completed. Our team reads every review and publishes it after approval — usually within a day or two.
            </p>
          </div>
          <Suspense fallback={<div className="h-[520px] animate-pulse rounded-[1.75rem] border bg-card" />}>
            <ReviewForm />
          </Suspense>
        </div>
      </section>

      <RentCta />
    </>
  );
}
