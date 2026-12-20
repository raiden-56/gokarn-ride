import { PanelSkeleton } from "@/features/admin/ops/components/skeletons";

export default function Loading() {
  return <PanelSkeleton rows={10} className="mx-auto max-w-3xl" />;
}
