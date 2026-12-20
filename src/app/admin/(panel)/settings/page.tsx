import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/admin/page-header";
import { formatDateTime } from "@/lib/format";
import { SettingsForm } from "@/features/admin/settings/settings-form";
import type { BusinessSettings } from "@/types/db";

export const metadata = { title: "Business settings" };

export default async function SettingsPage() {
  await requireRole("super_admin", "/admin/settings");
  const supabase = await createClient();
  const { data } = await supabase.from("business_settings").select("*").eq("id", 1).single<BusinessSettings>();
  if (!data) throw new Error("Business settings row is missing. Run the database migrations.");
  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader
        title="Business settings"
        description={`How the business runs: contact details, billing rules, holds, payments, delivery and policies. Last changed ${formatDateTime(data.updated_at)}. Every change is recorded in the audit log.`}
      />
      <SettingsForm settings={data} />
    </div>
  );
}
