import { Skeleton } from "@/components/ui/skeleton";

/** Shared fallback for public pages without their own loading UI (kept neutral on purpose). */
export default function Loading() {
  return (
    <div className="container-page pt-28 pb-24 lg:pt-36" aria-busy="true" aria-label="Loading">
      <Skeleton className="h-3 w-24 rounded-full" />
      <Skeleton className="mt-4 h-12 w-full max-w-2xl rounded-2xl sm:h-16" />
      <Skeleton className="mt-4 h-5 w-full max-w-xl rounded-full" />
      <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 3 }, (_, i) => (
          <div key={i} className="overflow-hidden rounded-[1.75rem] border bg-card">
            <Skeleton className="aspect-[4/3] rounded-none" />
            <div className="space-y-3 p-6">
              <Skeleton className="h-5 w-2/3" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-4/5" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
