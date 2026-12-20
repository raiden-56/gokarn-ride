"use client";

import Link from "next/link";
import { useState } from "react";
import { Bell, ExternalLink, LogOut, Menu, KeyRound } from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ThemeToggle } from "@/components/site/theme-toggle";
import { LogoMark } from "@/components/site/logo";
import { formatRelative } from "@/lib/format";
import type { Notification } from "@/types/db";
import { AdminNavList } from "./admin-sidebar";
import type { AdminNavItem } from "./nav-config";
import { markNotificationsRead, signOutAdmin } from "@/features/admin/session-actions";

export function AdminTopbar({
  items, badges, userName, roleLabel, notifications,
}: { items: AdminNavItem[]; badges: Record<string, number>; userName: string; roleLabel: string; notifications: Notification[] }) {
  const [open, setOpen] = useState(false);
  const unread = notifications.filter((n) => !n.read_at).length;
  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-background/90 px-4 backdrop-blur lg:px-6">
      <button className="inline-flex size-9 items-center justify-center rounded-lg hover:bg-muted lg:hidden" onClick={() => setOpen(true)} aria-label="Open navigation">
        <Menu className="size-5" />
      </button>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="left" className="w-72 overflow-y-auto p-4">
          <SheetHeader className="px-1">
            <SheetTitle className="flex items-center gap-2"><LogoMark className="size-7" /> Admin</SheetTitle>
          </SheetHeader>
          <AdminNavList items={items} badges={badges} onNavigate={() => setOpen(false)} />
        </SheetContent>
      </Sheet>
      <div className="flex-1" />
      <Link href="/" target="_blank" className="hidden items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm text-muted-foreground hover:bg-muted sm:inline-flex">
        View site <ExternalLink className="size-3.5" />
      </Link>
      <ThemeToggle />
      <DropdownMenu>
        <DropdownMenuTrigger className="relative inline-flex size-9 items-center justify-center rounded-full hover:bg-muted" aria-label={`Notifications (${unread} unread)`}>
          <Bell className="size-4" />
          {unread > 0 && <span className="absolute top-1 right-1 flex size-4 items-center justify-center rounded-full bg-coral text-[10px] font-semibold text-white">{unread > 9 ? "9+" : unread}</span>}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-80">
          <DropdownMenuLabel className="flex items-center justify-between">
            Notifications
            {unread > 0 && (
              <button className="text-xs font-normal text-primary hover:underline" onClick={() => markNotificationsRead()}>Mark all read</button>
            )}
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <div className="max-h-96 overflow-y-auto" data-lenis-prevent>
            {notifications.length === 0 && <p className="px-2 py-6 text-center text-sm text-muted-foreground">You&apos;re all caught up.</p>}
            {notifications.map((n) => (
              <DropdownMenuItem key={n.id} render={<Link href={n.booking_id ? `/admin/bookings/${n.booking_id}` : "/admin/enquiries"} />} className="flex flex-col items-start gap-0.5 py-2">
                <span className="flex w-full items-center gap-2 text-sm font-medium">
                  {!n.read_at && <span className="size-1.5 shrink-0 rounded-full bg-coral" />}
                  <span className="truncate">{n.title}</span>
                </span>
                {n.body && <span className="line-clamp-2 text-xs text-muted-foreground">{n.body}</span>}
                <span className="text-[11px] text-muted-foreground">{formatRelative(n.created_at)}</span>
              </DropdownMenuItem>
            ))}
          </div>
        </DropdownMenuContent>
      </DropdownMenu>
      <DropdownMenu>
        <DropdownMenuTrigger className="flex items-center gap-2 rounded-full py-1 pr-2 pl-1 hover:bg-muted">
          <span className="flex size-7 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
            {userName.split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase() || "A"}
          </span>
          <span className="hidden text-left text-xs leading-tight sm:block">
            <span className="block font-medium">{userName}</span>
            <span className="text-muted-foreground">{roleLabel}</span>
          </span>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          <DropdownMenuItem render={<Link href="/admin/account" />}><KeyRound className="size-4" /> Change password</DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={() => signOutAdmin()}><LogOut className="size-4" /> Sign out</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </header>
  );
}
