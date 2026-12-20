import type { Metadata } from "next";
import { SiteHeader } from "@/components/site/site-header";
import { SiteFooter } from "@/components/site/site-footer";
import { WhatsAppFab } from "@/components/site/whatsapp-fab";
import { getSiteSettings } from "@/features/site/queries";

export const metadata: Metadata = {
  title: { default: "My account", template: "%s · Gokarna Ride" },
  robots: { index: false, follow: false },
};

export default async function AccountLayout({ children }: LayoutProps<"/account">) {
  const settings = await getSiteSettings();
  return (
    <>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60] focus:rounded-full focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-foreground">
        Skip to content
      </a>
      <SiteHeader businessName={settings.business_name} />
      <main id="main" className="min-h-dvh">{children}</main>
      <SiteFooter settings={settings} />
      <WhatsAppFab number={settings.whatsapp_number} businessName={settings.business_name} />
    </>
  );
}
