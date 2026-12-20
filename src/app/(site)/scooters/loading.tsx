import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div className="pt-28 pb-24 lg:pt-36" aria-busy="true" aria-label="Loading vehicles">
      <div className="container-page">
        <Skeleton className="h-3 w-24 rounded-full" />
        <Skeleton className="mt-4 h-12 w-full max-w-2xl rounded-2xl" />
        <Skeleton className="mt-3 h-5 w-full max-w-xl rounded-full" />
      </div>
      <div className="container-page mt-12 grid gap-8 lg:grid-cols-[300px_1fr] lg:gap-10">
        <Skeleton className="hidden h-[520px] rounded-[1.5rem] lg:block" />
        <div className="grid gap-6 sm:grid-cols-2 2xl:grid-cols-3">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="overflow-hidden rounded-[1.75rem] border bg-card">
              <Skeleton className="aspect-[4/3] rounded-none" />
              <div className="space-y-4 p-6">
                <div className="flex justify-between gap-4">
                  <div className="space-y-2">
                    <Skeleton className="h-3 w-16" />
                    <Skeleton className="h-6 w-40" />
                  </div>
                  <Skeleton className="h-8 w-20" />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  {Array.from({ length: 4 }, (_, k) => (
                    <Skeleton key={k} className="h-4 w-24" />
                  ))}
                </div>
                <div className="flex gap-2 pt-2">
                  <Skeleton className="h-11 flex-1 rounded-full" />
                  <Skeleton className="h-11 flex-1 rounded-full" />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
