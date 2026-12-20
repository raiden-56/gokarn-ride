import type { Metadata } from "next";
import { ArrowUpRight, Clock, Mail, MapPin, MessageCircle, Phone } from "lucide-react";
import { getSiteSettings } from "@/features/site/queries";
import { Reveal } from "@/components/site/motion";
import { PageIntro } from "@/features/explore/editorial";
import { whatsappLink } from "@/features/whatsapp/templates";
import { ContactForm } from "./contact-form";

export const revalidate = 60;

export const metadata: Metadata = {
  title: "Contact — scooter rental shop in Gokarna",
  description: "Call, WhatsApp or visit Gokarna Ride. Find our scooter rental shop in Gokarna on the map, see opening hours, or send us an enquiry about availability and hotel delivery.",
  alternates: { canonical: "/contact" },
  openGraph: { title: "Contact Gokarna Ride", url: "/contact" },
};

export default async function ContactPage() {
  const s = await getSiteSettings();
  const wa = s.whatsapp_number ? whatsappLink(s.whatsapp_number, `Hi ${s.business_name}, I have a question about renting a scooter in Gokarna.`) : "";
  const hasCoords = s.shop_lat !== null && s.shop_lng !== null;
  const mapUrl = s.shop_map_url || (hasCoords ? `https://www.google.com/maps/search/?api=1&query=${s.shop_lat},${s.shop_lng}` : "");

  const cards = [
    s.phone && { icon: Phone, label: "Call us", value: s.phone, href: `tel:${s.phone.replace(/[^\d+]/g, "")}`, external: false },
    wa && { icon: MessageCircle, label: "WhatsApp", value: "Chat with us", href: wa, external: true },
    s.email && { icon: Mail, label: "Email", value: s.email, href: `mailto:${s.email}`, external: false },
    s.shop_address && { icon: MapPin, label: "Visit the shop", value: s.shop_address, href: mapUrl || undefined, external: true },
  ].filter(Boolean) as { icon: typeof Phone; label: string; value: string; href?: string; external: boolean }[];

  return (
    <>
      <PageIntro eyebrow="Contact" title="Talk to the people who look after your ride" lead="Questions about dates, delivery to your stay or the best route to Yana? Reach us however suits you — we're local and happy to help." />

      <section className="container-page pb-14">
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {cards.map((c, i) => (
            <Reveal as="li" key={c.label} delay={i * 0.05}>
              {c.href ? (
                <a
                  href={c.href}
                  {...(c.external ? { target: "_blank", rel: "noreferrer" } : {})}
                  className="group flex h-full flex-col rounded-[1.5rem] border bg-card p-6 transition-colors hover:border-primary/40"
                >
                  <span className="flex items-center justify-between">
                    <span className="flex size-11 items-center justify-center rounded-full bg-primary/10 text-primary"><c.icon className="size-5" aria-hidden /></span>
                    <ArrowUpRight className="size-4 opacity-40 transition-opacity group-hover:opacity-100" aria-hidden />
                  </span>
                  <span className="mt-6 text-xs font-semibold tracking-[0.14em] text-muted-foreground uppercase">{c.label}</span>
                  <span className="mt-1 font-medium break-words">{c.value}</span>
                </a>
              ) : (
                <div className="flex h-full flex-col rounded-[1.5rem] border bg-card p-6">
                  <span className="flex size-11 items-center justify-center rounded-full bg-primary/10 text-primary"><c.icon className="size-5" aria-hidden /></span>
                  <span className="mt-6 text-xs font-semibold tracking-[0.14em] text-muted-foreground uppercase">{c.label}</span>
                  <span className="mt-1 font-medium">{c.value}</span>
                </div>
              )}
            </Reveal>
          ))}
        </ul>
        {s.opening_hours && (
          <p className="mt-6 flex items-center gap-2 text-sm text-muted-foreground">
            <Clock className="size-4 text-primary" aria-hidden /> Opening hours: <span className="font-medium text-foreground">{s.opening_hours}</span>
          </p>
        )}
      </section>

      <section className="container-page grid gap-10 pb-20 lg:grid-cols-[1fr_1.1fr] lg:gap-12">
        <Reveal>
          {hasCoords ? (
            <div className="overflow-hidden rounded-[1.75rem] border bg-card">
              <iframe
                title={`Map showing ${s.business_name} in Gokarna`}
                src={`https://www.google.com/maps?q=${s.shop_lat},${s.shop_lng}&z=15&output=embed`}
                className="aspect-[4/3] w-full border-0 lg:aspect-auto lg:h-[520px]"
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
              />
              {mapUrl && (
                <a href={mapUrl} target="_blank" rel="noreferrer" className="flex items-center justify-between gap-3 border-t px-5 py-4 text-sm font-semibold text-primary hover:bg-muted">
                  Get directions in Google Maps <ArrowUpRight className="size-4" aria-hidden />
                </a>
              )}
            </div>
          ) : (
            <div className="rounded-[1.75rem] border border-dashed bg-card/60 p-8 text-muted-foreground">
              <p>{s.shop_address || "Our shop location will be shown here soon."}</p>
            </div>
          )}
        </Reveal>
        <Reveal delay={0.08}>
          <h2 className="mb-5 font-display text-3xl font-medium">Send us a message</h2>
          <ContactForm whatsappUrl={wa || undefined} />
        </Reveal>
      </section>
    </>
  );
}
