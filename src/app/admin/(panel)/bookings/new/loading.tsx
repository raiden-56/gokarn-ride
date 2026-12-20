import { HeaderSkeleton, PanelSkeleton } from "@/features/admin/ops/components/skeletons";

export default function Loading() {
  return (
    <div>
      <HeaderSkeleton actions={0} />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <PanelSkeleton rows={3} />
          <PanelSkeleton rows={4} />
        </div>
        <PanelSkeleton rows={6} />
      </div>
    </div>
  );
}
