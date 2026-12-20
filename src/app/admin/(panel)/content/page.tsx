import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { siteUrl } from "@/lib/env";
import { PageHeader } from "@/components/admin/page-header";
import { LinkTabs } from "@/features/admin/content/link-tabs";
import { FaqManager } from "@/features/admin/content/faq-manager";
import { GalleryManager } from "@/features/admin/content/gallery-manager";
import { TrustManager, type TrustRow } from "@/features/admin/content/trust-manager";
import { TemplatesEditor } from "@/features/admin/content/templates-editor";
import { bookingTemplateVars } from "@/features/whatsapp/templates";
import { zonedDateTime, addDaysToKey, todayKey } from "@/lib/time";
import { formatDateTime, formatINR } from "@/lib/format";
import type { BusinessSettings, Faq, GalleryImage, TrustPoint, WhatsappTemplate } from "@/types/db";

export const metadata = { title: "Site content" };

const TABS = ["faqs", "gallery", "trust", "templates"] as const;
type Tab = (typeof TABS)[number];

export default async function ContentPage({ searchParams }: PageProps<"/admin/content">) {
  await requireRole("admin", "/admin/content");
  const sp = await searchParams;
  const tab: Tab = (TABS as readonly string[]).includes(String(sp.tab)) ? (sp.tab as Tab) : "faqs";
  const supabase = await createClient();

  const counts = await Promise.all([
    supabase.from("faqs").select("id", { count: "exact", head: true }),
    supabase.from("gallery_images").select("id", { count: "exact", head: true }),
    supabase.from("trust_points").select("id", { count: "exact", head: true }),
    supabase.from("whatsapp_templates").select("id", { count: "exact", head: true }),
  ]);

  let body: React.ReactNode = null;
  if (tab === "faqs") {
    const { data } = await supabase.from("faqs").select("*").order("sort_order");
    body = <FaqManager faqs={(data ?? []) as Faq[]} />;
  } else if (tab === "gallery") {
    const { data } = await supabase.from("gallery_images").select("*").order("sort_order");
    body = <GalleryManager images={(data ?? []) as GalleryImage[]} />;
  } else if (tab === "trust") {
    const { data } = await supabase.from("trust_points").select("*, verifier:profiles!trust_points_verified_by_fkey(full_name)").order("sort_order");
    const rows: TrustRow[] = ((data ?? []) as (TrustPoint & { verifier: { full_name: string } | null })[]).map(({ verifier, ...p }) => ({
      ...p,
      verified_by_name: verifier ? verifier.full_name || "an admin" : null,
    }));
    body = <TrustManager points={rows} />;
  } else {
    const [{ data: templates }, { data: settings }] = await Promise.all([
      supabase.from("whatsapp_templates").select("*").order("name"),
      supabase.from("business_settings").select("*").eq("id", 1).maybeSingle<BusinessSettings>(),
    ]);
    const day = addDaysToKey(todayKey(), 3);
    const pickup = zonedDateTime(day, "09:00").toISOString();
    const ret = zonedDateTime(addDaysToKey(day, 2), "09:00").toISOString();
    const sampleVars = bookingTemplateVars(
      {
        reference: "GR-2412-7Q4K",
        customer_name: "Ananya Rao",
        vehicle_name: "Honda Activa 6G",
        pickup_at: pickup,
        return_at: ret,
        pickup_mode: "delivery",
        total_amount: 1400,
        advance_required: 420,
        deposit_amount: 2000,
        amount_paid: 420,
        hold_expires_at: zonedDateTime(addDaysToKey(day, -1), "18:00").toISOString(),
        delivery_address: "Zostel Gokarna, Kudle Beach Road",
      },
      {
        business_name: settings?.business_name || "Gokarna Ride",
        shop_address: settings?.shop_address || "",
        shop_map_url: settings?.shop_map_url || "",
        upi_id: settings?.upi_id || "",
        phone: settings?.phone || "",
      },
      siteUrl,
      {
        refund_amount: formatINR(2000),
        new_return: formatDateTime(zonedDateTime(addDaysToKey(day, 3), "09:00")),
        extension_amount: formatINR(700),
      },
    );
    body = <TemplatesEditor templates={(templates ?? []) as WhatsappTemplate[]} sampleVars={sampleVars} />;
  }

  return (
    <>
      <PageHeader title="Site content" description="FAQs, gallery, “Why choose us” points and WhatsApp message templates. Changes appear on the website within a minute." />
      <LinkTabs
        active={tab}
        tabs={[
          { key: "faqs", label: "FAQs", href: "/admin/content", count: counts[0].count ?? 0 },
          { key: "gallery", label: "Gallery", href: "/admin/content?tab=gallery", count: counts[1].count ?? 0 },
          { key: "trust", label: "Why choose us", href: "/admin/content?tab=trust", count: counts[2].count ?? 0 },
          { key: "templates", label: "WhatsApp templates", href: "/admin/content?tab=templates", count: counts[3].count ?? 0 },
        ]}
      />
      {body}
    </>
  );
}
