import { Skeleton } from "@/components/ui/skeleton";

/** Generic admin page skeleton: header, optional KPI row, optional tabs, list rows. */
export function PageSkeleton({ stats = 0, tabs = false, rows = 6, chart = false, form = false }: { stats?: number; tabs?: boolean; rows?: number; chart?: boolean; form?: boolean }) {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <Skeleton className="h-8 w-56" />
          <Skeleton className="h-4 w-80 max-w-full" />
        </div>
        <Skeleton className="h-8 w-32" />
      </div>
      {tabs && <Skeleton className="h-10 w-80 max-w-full rounded-xl" />}
      {stats > 0 && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {Array.from({ length: stats }).map((_, i) => (
            <Skeleton key={i} className="h-24 rounded-xl" />
          ))}
        </div>
      )}
      {chart && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Skeleton className="h-72 rounded-xl" />
          <Skeleton className="h-72 rounded-xl" />
        </div>
      )}
      {form ? (
        <div className="space-y-4">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="space-y-4 rounded-xl border bg-card p-5">
              <Skeleton className="h-4 w-40" />
              <div className="grid gap-4 sm:grid-cols-2">
                {Array.from({ length: 4 }).map((__, j) => (
                  <Skeleton key={j} className="h-12" />
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : (
        rows > 0 && (
          <div className="divide-y rounded-xl border bg-card">
            {Array.from({ length: rows }).map((_, i) => (
              <div key={i} className="flex items-center gap-4 p-4">
                <Skeleton className="size-12 rounded-lg" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-1/3" />
                  <Skeleton className="h-3 w-1/2" />
                </div>
                <Skeleton className="h-6 w-20" />
              </div>
            ))}
          </div>
        )
      )}
    </div>
  );
}
