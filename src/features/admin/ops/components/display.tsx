// Presentational helpers (server- and client-safe: no hooks).

import Link from "next/link";
import { MapPin, MessageCircle, Phone } from "lucide-react";
import { formatPhone } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { DeliveryDetails } from "@/types/db";

export function KeyValue({ items, className, cols = 2 }: { items: { label: string; value: React.ReactNode; hidden?: boolean }[]; className?: string; cols?: 1 | 2 | 3 }) {
  return (
    <dl className={cn("grid gap-x-6 gap-y-3 text-sm", cols === 1 ? "grid-cols-1" : cols === 2 ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-2 lg:grid-cols-3", className)}>
      {items
        .filter((i) => !i.hidden)
        .map((i) => (
          <div key={i.label} className="min-w-0">
            <dt className="text-xs text-muted-foreground">{i.label}</dt>
            <dd className="mt-0.5 break-words">{i.value ?? "—"}</dd>
          </div>
        ))}
    </dl>
  );
}

export function TelLink({ phone, className }: { phone: string | null | undefined; className?: string }) {
  if (!phone) return <span className="text-muted-foreground">—</span>;
  const digits = phone.replace(/\D/g, "");
  return (
    <a href={`tel:+${digits}`} className={cn("inline-flex items-center gap-1 tabular text-foreground hover:text-primary hover:underline", className)}>
      <Phone className="size-3.5 text-muted-foreground" />
      {formatPhone(digits)}
    </a>
  );
}

export function WhatsAppChatLink({ phone, className }: { phone: string | null | undefined; className?: string }) {
  if (!phone) return null;
  return (
    <a href={`https://wa.me/${phone.replace(/\D/g, "")}`} target="_blank" rel="noreferrer" className={cn("inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline", className)}>
      <MessageCircle className="size-3.5" /> Chat
    </a>
  );
}

export function MapLink({ href, label = "Open map" }: { href: string | null | undefined; label?: string }) {
  if (!href) return null;
  const safe = /^https?:\/\//i.test(href) ? href : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(href)}`;
  return (
    <a href={safe} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
      <MapPin className="size-3.5" /> {label}
    </a>
  );
}

export function DeliveryDetailsBlock({ details, zoneName }: { details: DeliveryDetails | null | undefined; zoneName?: string | null }) {
  if (!details && !zoneName) return <p className="text-sm text-muted-foreground">No address given.</p>;
  const d = details ?? {};
  const mapHref = d.maps_link || (d.address ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([d.hotel_name, d.address, "Gokarna"].filter(Boolean).join(", "))}` : "");
  return (
    <div className="space-y-1 text-sm">
      {d.hotel_name && <p className="font-medium">{d.hotel_name}</p>}
      {d.address && <p className="text-muted-foreground">{d.address}</p>}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-0.5">
        {zoneName && <span className="text-xs text-muted-foreground">Zone: {zoneName}</span>}
        {d.slot && <span className="text-xs text-muted-foreground">Slot: {d.slot}</span>}
        {d.contact_phone && <TelLink phone={d.contact_phone} className="text-xs" />}
        <MapLink href={mapHref} />
      </div>
      {d.instructions && <p className="rounded-md bg-muted/60 px-2 py-1 text-xs text-muted-foreground">“{d.instructions}”</p>}
    </div>
  );
}

export function SectionAnchor({ id }: { id: string }) {
  return <span id={id} className="block scroll-mt-20" aria-hidden />;
}

export function BookingRefLink({ id, reference, className }: { id: string; reference: string; className?: string }) {
  return (
    <Link href={`/admin/bookings/${id}`} className={cn("font-mono text-xs font-semibold tracking-wide text-primary hover:underline", className)}>
      {reference}
    </Link>
  );
}

export function MiniStat({ label, value, className }: { label: string; value: React.ReactNode; className?: string }) {
  return (
    <div className={cn("rounded-lg border bg-background/60 px-3 py-2", className)}>
      <p className="text-[11px] text-muted-foreground">{label}</p>
      <p className="tabular text-sm font-semibold">{value}</p>
    </div>
  );
}
