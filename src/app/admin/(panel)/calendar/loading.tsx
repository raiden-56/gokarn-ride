import { HeaderSkeleton, PanelSkeleton } from "@/features/admin/ops/components/skeletons";

export default function Loading() {
  return (
    <div>
      <HeaderSkeleton actions={3} />
      <PanelSkeleton rows={8} />
    </div>
  );
}
