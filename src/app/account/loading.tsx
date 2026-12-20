import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div aria-busy="true" className="container-page pt-28 pb-24 sm:pt-36">
      <span className="sr-only">Loading your account…</span>
      <Skeleton className="h-3 w-28 rounded-full" />
      <Skeleton className="mt-4 h-12 w-72 max-w-full rounded-2xl" />
      <div className="mt-12 grid gap-10 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-3">
          {Array.from({ length: 3 }, (_, i) => (
            <Skeleton key={i} className="h-28 rounded-2xl" />
          ))}
        </div>
        <Skeleton className="h-56 rounded-[1.5rem]" />
      </div>
    </div>
  );
}
