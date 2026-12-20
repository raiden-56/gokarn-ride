"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bike, CalendarCheck, CalendarRange, ChartColumn, FileText, History, Inbox, IndianRupee, LayoutDashboard, MapPinned, ScanLine,
  MessageSquare, Settings, ShieldCheck, Star, Tags, TicketPercent, Truck, UserCog, Users, type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { AdminNavItem } from "./nav-config";

const ICONS: Record<string, LucideIcon> = {
  Bike, CalendarCheck, CalendarRange, ChartColumn, FileText, History, Inbox, IndianRupee, LayoutDashboard, MapPinned, ScanLine,
  MessageSquare, Settings, ShieldCheck, Star, Tags, TicketPercent, Truck, UserCog, Users,
};

export function AdminNavList({ items, badges, onNavigate }: { items: AdminNavItem[]; badges?: Record<string, number>; onNavigate?: () => void }) {
  const pathname = usePathname();
  const groups = ["Operations", "Business", "Content", "System"] as const;
  return (
    <nav className="space-y-6" aria-label="Admin">
      {groups.map((g) => {
        const list = items.filter((i) => i.group === g);
        if (!list.length) return null;
        return (
          <div key={g}>
            <p className="mb-1.5 px-3 text-[11px] font-semibold tracking-[0.14em] text-muted-foreground uppercase">{g}</p>
            <ul className="space-y-0.5">
              {list.map((item) => {
                const Icon = ICONS[item.icon] ?? LayoutDashboard;
                const active = item.href === "/admin" ? pathname === "/admin" : pathname.startsWith(item.href);
                const badge = badges?.[item.href];
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={onNavigate}
                      className={cn(
                        "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                        active ? "bg-primary text-primary-foreground" : "text-foreground/80 hover:bg-sidebar-accent hover:text-foreground",
                      )}
                    >
                      <Icon className="size-4 shrink-0" />
                      <span className="flex-1 truncate">{item.label}</span>
                      {badge ? (
                        <span className={cn("rounded-full px-1.5 text-[11px] tabular", active ? "bg-primary-foreground/20" : "bg-coral text-white")}>{badge}</span>
                      ) : null}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </nav>
  );
}
