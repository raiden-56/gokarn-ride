import { Skeleton } from "@/components/ui/skeleton";

/** Loading state for pages that open with a dark full-bleed hero. */
export function DarkHeroPageSkeleton({ cards = 6 }: { cards?: number }) {
  return (
    <div aria-busy="true" aria-live="polite">
      <span className="sr-only">Loading…</span>
      <div className="flex min-h-[72svh] items-end bg-lagoon-deep">
        <div className="container-page space-y-5 pb-16">
          <div className="h-3 w-40 animate-pulse rounded-full bg-sand/20" />
          <div className="h-14 w-full max-w-2xl animate-pulse rounded-2xl bg-sand/15" />
          <div className="h-14 w-2/3 max-w-xl animate-pulse rounded-2xl bg-sand/10" />
          <div className="h-5 w-full max-w-lg animate-pulse rounded-full bg-sand/10" />
        </div>
      </div>
      <CardGridSkeleton cards={cards} />
    </div>
  );
}

/** Loading state for standard pages (top padding under the fixed header). */
export function StandardPageSkeleton({ cards = 3, form = false }: { cards?: number; form?: boolean }) {
  return (
    <div aria-busy="true" aria-live="polite" className="pt-28 sm:pt-36">
      <span className="sr-only">Loading…</span>
      <div className="container-page space-y-5">
        <Skeleton className="h-3 w-32 rounded-full" />
        <Skeleton className="h-12 w-full max-w-2xl rounded-2xl" />
        <Skeleton className="h-5 w-full max-w-xl rounded-full" />
      </div>
      {form ? (
        <div className="container-page mt-12 grid gap-6 lg:grid-cols-[1fr_1.2fr]">
          <Skeleton className="h-80 rounded-[1.75rem]" />
          <Skeleton className="h-96 rounded-[1.75rem]" />
        </div>
      ) : (
        <CardGridSkeleton cards={cards} />
      )}
    </div>
  );
}

function CardGridSkeleton({ cards }: { cards: number }) {
  return (
    <div className="container-page grid gap-6 py-16 sm:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: cards }, (_, i) => (
        <div key={i} className="overflow-hidden rounded-[1.75rem] border bg-card">
          <Skeleton className="aspect-[4/3] rounded-none" />
          <div className="space-y-3 p-6">
            <Skeleton className="h-3 w-20 rounded-full" />
            <Skeleton className="h-7 w-3/4 rounded-lg" />
            <Skeleton className="h-4 w-full rounded-full" />
          </div>
        </div>
      ))}
    </div>
  );
}
