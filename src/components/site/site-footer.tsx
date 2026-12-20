import Link from "next/link";
import { MapPin, Phone, Mail, Clock } from "lucide-react";
import type { BusinessSettings } from "@/types/db";
import { Logo } from "./logo";

export function SiteFooter({ settings }: { settings: BusinessSettings }) {
  const year = new Date().getFullYear();
  return (
    <footer className="relative overflow-hidden bg-ink text-sand">
      <div className="container-page grid gap-12 py-16 md:grid-cols-[1.4fr_1fr_1fr_1.2fr]">
        <div className="space-y-4">
          <Logo name={settings.business_name} light />
          <p className="max-w-xs text-sm text-sand/70">{settings.tagline || "Scooter rentals for the Konkan coast."}</p>
        </div>
        <div>
          <p className="mb-4 text-xs font-semibold tracking-[0.18em] text-gold uppercase">Ride</p>
          <ul className="space-y-2.5 text-sm text-sand/80">
            <li><Link className="hover:text-sand" href="/scooters">Rent a scooter</Link></li>
            <li><Link className="hover:text-sand" href="/compare">Compare vehicles</Link></li>
            <li><Link className="hover:text-sand" href="/how-it-works">How it works</Link></li>
            <li><Link className="hover:text-sand" href="/my-booking">Track my booking</Link></li>
            <li><Link className="hover:text-sand" href="/account">My account</Link></li>
          </ul>
        </div>
        <div>
          <p className="mb-4 text-xs font-semibold tracking-[0.18em] text-gold uppercase">Discover</p>
          <ul className="space-y-2.5 text-sm text-sand/80">
            <li><Link className="hover:text-sand" href="/explore">Explore Gokarna</Link></li>
            <li><Link className="hover:text-sand" href="/explore#routes">Itineraries</Link></li>
            <li><Link className="hover:text-sand" href="/gallery">Gallery</Link></li>
            <li><Link className="hover:text-sand" href="/reviews">Reviews</Link></li>
            <li><Link className="hover:text-sand" href="/faq">FAQ</Link></li>
          </ul>
        </div>
        <div>
          <p className="mb-4 text-xs font-semibold tracking-[0.18em] text-gold uppercase">Visit us</p>
          <ul className="space-y-3 text-sm text-sand/80">
            {settings.shop_address && (
              <li className="flex gap-2.5"><MapPin className="mt-0.5 size-4 shrink-0 text-gold" />
                {settings.shop_map_url ? <a className="hover:text-sand" href={settings.shop_map_url} target="_blank" rel="noreferrer">{settings.shop_address}</a> : settings.shop_address}
              </li>
            )}
            {settings.phone && <li className="flex gap-2.5"><Phone className="mt-0.5 size-4 shrink-0 text-gold" /><a className="hover:text-sand" href={`tel:${settings.phone.replace(/\s/g, "")}`}>{settings.phone}</a></li>}
            {settings.email && <li className="flex gap-2.5"><Mail className="mt-0.5 size-4 shrink-0 text-gold" /><a className="hover:text-sand" href={`mailto:${settings.email}`}>{settings.email}</a></li>}
            {settings.opening_hours && <li className="flex gap-2.5"><Clock className="mt-0.5 size-4 shrink-0 text-gold" />{settings.opening_hours}</li>}
          </ul>
        </div>
      </div>
      <div className="border-t border-sand/10">
        <div className="container-page flex flex-col gap-2 py-6 text-xs text-sand/50 sm:flex-row sm:items-center sm:justify-between">
          <p>© {year} {settings.business_name}. All rentals subject to availability and admin confirmation.</p>
          <p className="flex gap-4">
            <Link className="hover:text-sand" href="/terms">Rental terms</Link>
            <Link className="hover:text-sand" href="/credits">Photo credits</Link>
          </p>
        </div>
      </div>
      <p aria-hidden className="pointer-events-none absolute -bottom-6 left-1/2 -translate-x-1/2 font-display text-[18vw] leading-none font-semibold whitespace-nowrap text-sand/[0.04] select-none">
        Gokarna
      </p>
    </footer>
  );
}
