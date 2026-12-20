import { Skeleton } from "@/components/ui/skeleton";

/** Generic admin page skeleton used by loading.tsx files in this area. */
export function AdminPageSkeleton({ stats = 0, rows = 5, variant = "list", header = true }: { stats?: number; rows?: number; variant?: "list" | "grid" | "detail"; header?: boolean }) {
  return (
    <div aria-busy="true" aria-label="Loading" className="space-y-6">
      {header && (
      <div className="flex items-end justify-between gap-4">
        <div className="space-y-2">
          <Skeleton className="h-8 w-56" />
          <Skeleton className="h-4 w-80 max-w-full" />
        </div>
        <Skeleton className="hidden h-8 w-32 sm:block" />
      </div>
      )}
      {stats > 0 && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {Array.from({ length: stats }).map((_, i) => (
            <Skeleton key={i} className="h-24 rounded-xl" />
          ))}
        </div>
      )}
      {variant === "grid" ? (
        <div className="grid grid-cols-7 gap-1.5">
          {Array.from({ length: 35 }).map((_, i) => (
            <Skeleton key={i} className="h-20 rounded-lg sm:h-24" />
          ))}
        </div>
      ) : variant === "detail" ? (
        <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
          <Skeleton className="h-[480px] rounded-xl" />
          <div className="space-y-4">
            <Skeleton className="h-48 rounded-xl" />
            <Skeleton className="h-64 rounded-xl" />
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {Array.from({ length: rows }).map((_, i) => (
            <Skeleton key={i} className="h-24 rounded-xl" />
          ))}
        </div>
      )}
    </div>
  );
}
