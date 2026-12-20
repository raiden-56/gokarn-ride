import { HeaderSkeleton, PanelSkeleton } from "@/features/admin/ops/components/skeletons";

export default function Loading() {
  return (
    <div className="max-w-xl">
      <HeaderSkeleton actions={0} />
      <PanelSkeleton rows={3} />
    </div>
  );
}
