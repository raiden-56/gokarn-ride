import { CardGridSkeleton, HeaderSkeleton } from "@/features/admin/ops/components/skeletons";

export default function Loading() {
  return (
    <div>
      <HeaderSkeleton />
      <CardGridSkeleton />
    </div>
  );
}
