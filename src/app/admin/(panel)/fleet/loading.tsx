import { AdminPageSkeleton } from "@/features/admin/fleet/skeletons";

export default function Loading() {
  return <AdminPageSkeleton stats={6} rows={4} />;
}
