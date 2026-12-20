import { SiteHeader } from "@/components/site/site-header";
import { SiteFooter } from "@/components/site/site-footer";
import { SmoothScroll } from "@/components/site/motion";
import { WhatsAppFab } from "@/components/site/whatsapp-fab";
import { getSiteSettings } from "@/features/site/queries";
import { DemoBar } from "@/features/demo/demo-bar";

export default async function SiteLayout({ children }: LayoutProps<"/">) {
  const settings = await getSiteSettings();
  return (
    <>
      <SmoothScroll />
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60] focus:rounded-full focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-foreground">
        Skip to content
      </a>
      <SiteHeader businessName={settings.business_name} />
      <main id="main" className="min-h-dvh">{children}</main>
      <SiteFooter settings={settings} />
      <DemoBar />
      <WhatsAppFab number={settings.whatsapp_number} businessName={settings.business_name} />
    </>
  );
}
