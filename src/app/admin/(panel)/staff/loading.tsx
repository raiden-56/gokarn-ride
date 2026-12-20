import { PageSkeleton } from "@/features/admin/content/skeletons";

export default function Loading() {
  return <PageSkeleton stats={4} rows={5} />;
}
