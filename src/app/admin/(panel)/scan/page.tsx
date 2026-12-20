import type { Metadata } from "next";
import { PageHeader } from "@/components/admin/page-header";
import { requireRole } from "@/lib/auth";
import { PassScanner } from "@/features/admin/scan/pass-scanner";

export const metadata: Metadata = { title: "Scan rental pass" };

export default async function ScanPage() {
  await requireRole("staff", "/admin/scan");
  return (
    <>
      <PageHeader
        title="Scan rental pass"
        description="Scan the QR code on the customer's pass to open their check-in. The status shown there is always live from the booking."
      />
      <PassScanner />
    </>
  );
}
