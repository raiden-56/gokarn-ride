import { PageSkeleton } from "@/features/admin/content/skeletons";

export default function Loading() {
  return <PageSkeleton stats={8} chart rows={4} />;
}
