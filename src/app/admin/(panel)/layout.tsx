import { headers } from "next/headers";
import { requireRole, ROLE_RANK } from "@/lib/auth";
import { GUEST_USER_ID, isDemoMode } from "@/lib/demo/accounts";
import { signOutAdmin } from "@/features/admin/session-actions";
import { createClient } from "@/lib/supabase/server";
import { ADMIN_NAV } from "@/components/admin/nav-config";
import { AdminNavList } from "@/components/admin/admin-sidebar";
import { AdminTopbar } from "@/components/admin/admin-topbar";
import { Logo } from "@/components/site/logo";
import type { Notification } from "@/types/db";

export const dynamic = "force-dynamic";

const ROLE_LABEL = { super_admin: "Super admin", admin: "Admin", staff: "Staff", customer: "Customer" } as const;

export default async function AdminPanelLayout({ children }: LayoutProps<"/admin">) {
  // Return to the page that was asked for (e.g. a scanned rental pass) after sign-in.
  const requested = (await headers()).get("x-pathname");
  const user = await requireRole("staff", requested?.startsWith("/admin") ? requested : "/admin");
  const supabase = await createClient();
  // Release lapsed payment holds whenever the dashboard is used (cron does it too).
  await supabase.rpc("release_expired_holds");
  const [notifications, requests, enquiries] = await Promise.all([
    supabase.from("notifications").select("*").order("created_at", { ascending: false }).limit(15),
    supabase.from("bookings").select("id", { count: "exact", head: true }).in("status", ["new_request", "pending_confirmation"]),
    supabase.from("enquiries").select("id", { count: "exact", head: true }).eq("status", "new"),
  ]);
  const items = ADMIN_NAV.filter((i) => ROLE_RANK[user.profile.role] >= ROLE_RANK[i.minRole]);
  const badges: Record<string, number> = {
    "/admin/requests": requests.count ?? 0,
    "/admin/enquiries": enquiries.count ?? 0,
  };
  return (
    <div className="min-h-dvh bg-muted/40">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r bg-sidebar lg:flex">
        <div className="flex h-14 items-center border-b px-4">
          <Logo className="[&_span]:text-lg [&_svg]:size-7" />
        </div>
        <div className="flex-1 overflow-y-auto px-3 py-5">
          <AdminNavList items={items} badges={badges} />
        </div>
        {isDemoMode && (
          <p className="m-3 rounded-lg bg-gold/15 p-2.5 text-[11px] leading-snug text-foreground/80">
            Demo mode: sample data that resets daily. Nothing is booked or charged.
          </p>
        )}
        {!isDemoMode && user.profile.is_dev_seed && (
          <p className="m-3 rounded-lg bg-coral/10 p-2.5 text-[11px] leading-snug text-coral">
            Development seed account. Disable it before going live.
          </p>
        )}
      </aside>
      <div className="lg:pl-64">
        <AdminTopbar
          items={items}
          badges={badges}
          userName={user.profile.full_name || user.email || "Admin"}
          roleLabel={ROLE_LABEL[user.profile.role]}
          notifications={(notifications.data ?? []) as Notification[]}
        />
        {user.id === GUEST_USER_ID && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gold/40 bg-gold/15 px-4 py-2 text-sm lg:px-8">
            <p>
              <span className="font-semibold">Guest preview</span> · read-only. Look around freely; changes are switched off.
            </p>
            <form action={signOutAdmin}>
              <button type="submit" className="rounded-full bg-ink px-3 py-1 text-xs font-medium text-sand hover:bg-ink/85">
                Sign in to try actions
              </button>
            </form>
          </div>
        )}
        <main className="mx-auto w-full max-w-[1400px] p-4 pb-16 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
