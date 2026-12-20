import { ListPageSkeleton, StatGridSkeleton } from "@/features/admin/ops/components/skeletons";

export default function Loading() {
  return (
    <div className="space-y-4">
      <StatGridSkeleton count={4} />
      <ListPageSkeleton />
    </div>
  );
}
