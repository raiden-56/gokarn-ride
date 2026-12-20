"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarDays, SlidersHorizontal, Truck } from "lucide-react";
import { cn } from "@/lib/utils";

const TABS = [
  { href: "/admin/pricing", label: "Price calendar", icon: CalendarDays },
  { href: "/admin/pricing/rules", label: "Pricing rules", icon: SlidersHorizontal },
  { href: "/admin/pricing/delivery", label: "Delivery & extras", icon: Truck },
];

export function PricingNav() {
  const path = usePathname();
  return (
    <nav aria-label="Pricing sections" className="mb-6 -mx-4 overflow-x-auto px-4 lg:mx-0 lg:px-0">
      <ul className="flex w-max gap-1 rounded-xl border bg-card p-1">
        {TABS.map((t) => {
          const active = t.href === "/admin/pricing" ? path === t.href : path.startsWith(t.href);
          return (
            <li key={t.href}>
              <Link
                href={t.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm whitespace-nowrap transition-colors",
                  active ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                <t.icon className="size-4" />
                {t.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
