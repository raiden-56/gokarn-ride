import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowUpRight, Bike, CalendarClock, LayoutDashboard, LogOut, Mail, Phone, User } from "lucide-react";
import { getSessionUser, ROLE_RANK } from "@/lib/auth";
import { formatDateTime, formatINR, formatPhone } from "@/lib/format";
import { LIVE_BOOKING_STATUSES, PENDING_REQUEST_STATUSES } from "@/lib/status";
import { cn } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";
import { BookingStatusBadge, PaymentStatusBadge } from "@/components/shared/booking-status-badge";
import { EmptyState } from "@/components/shared/empty-state";
import { SmartImage } from "@/components/shared/smart-image";
import { getCustomerBookings, type CustomerBooking } from "@/features/account/queries";
import { signOutCustomer } from "@/features/account/actions";

export const metadata: Metadata = { title: "My account" };

function BookingRow({ b }: { b: CustomerBooking }) {
  const name = b.vehicle?.name ?? "Vehicle";
  return (
    <li>
      <Link
        href={`/my-booking?ref=${encodeURIComponent(b.reference)}`}
        className="group grid grid-cols-[72px_1fr] gap-4 rounded-2xl border bg-card p-3 transition-colors hover:border-primary/40 sm:grid-cols-[96px_1fr_auto] sm:items-center sm:p-4"
      >
        <div className="relative aspect-square overflow-hidden rounded-xl bg-muted">
          <SmartImage src={b.vehicle?.image} alt={name} label={name} fill sizes="96px" />
        </div>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs tracking-wider text-muted-foreground">{b.reference}</span>
            <BookingStatusBadge status={b.status} customer />
          </div>
          <p className="mt-1 truncate font-display text-lg font-medium">{name}</p>
          <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
            <CalendarClock className="size-3.5" aria-hidden />
            {formatDateTime(b.pickup_at)} → {formatDateTime(b.return_at)}
          </p>
        </div>
        <div className="col-span-2 flex items-center justify-between gap-3 border-t pt-3 sm:col-span-1 sm:flex-col sm:items-end sm:border-0 sm:pt-0">
          <span className="font-display text-lg tabular">{formatINR(b.total_amount)}</span>
          <span className="flex items-center gap-2">
            <PaymentStatusBadge status={b.payment_status} />
            <ArrowUpRight className="size-4 opacity-40 transition-opacity group-hover:opacity-100" aria-hidden />
          </span>
        </div>
      </Link>
    </li>
  );
}

export default async function AccountPage() {
  const user = await getSessionUser();
  if (!user) redirect("/account/login?next=/account");
  const bookings = await getCustomerBookings(user.id);
  const isStaff = ROLE_RANK[user.profile.role] >= ROLE_RANK.staff;

  const upcoming = bookings.filter((b) => [...PENDING_REQUEST_STATUSES, ...LIVE_BOOKING_STATUSES, "returned"].includes(b.status));
  const past = bookings.filter((b) => !upcoming.includes(b));
  const awaiting = bookings.filter((b) => b.status === "awaiting_payment");
  const firstName = user.profile.full_name.split(" ")[0] || "there";

  return (
    <div className="container-page pt-28 pb-24 sm:pt-36">
      <div className="flex flex-wrap items-end justify-between gap-6">
        <div>
          <p className="eyebrow">My account</p>
          <h1 className="mt-3 font-display text-4xl font-medium sm:text-6xl">Hello, {firstName}</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/scooters" className={cn(buttonVariants({ size: "lg" }), "h-11 rounded-full px-5")}>
            <Bike className="size-4" /> Book a scooter
          </Link>
          <form action={signOutCustomer}>
            <button type="submit" className={cn(buttonVariants({ variant: "outline", size: "lg" }), "h-11 rounded-full px-5")}>
              <LogOut className="size-4" /> Sign out
            </button>
          </form>
        </div>
      </div>

      {isStaff && (
        <p className="mt-6 flex flex-wrap items-center gap-2 rounded-2xl border border-primary/30 bg-primary/[0.06] px-5 py-4 text-sm">
          <LayoutDashboard className="size-4 text-primary" aria-hidden /> You&apos;re signed in with a team account.
          <Link href="/admin" className="font-semibold text-primary hover:underline">Open the admin console</Link>
        </p>
      )}

      {awaiting.length > 0 && (
        <div className="mt-8 rounded-2xl border-2 border-gold/60 bg-gold/[0.08] px-5 py-4">
          <p className="font-semibold">Advance payment needed</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {awaiting.length === 1 ? "One booking is" : `${awaiting.length} bookings are`} approved and held for you. Open {awaiting.length === 1 ? "it" : "them"} to see the UPI details and the hold expiry.
          </p>
        </div>
      )}

      <div className="mt-12 grid gap-10 lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-14">
        <div className="space-y-12">
          <section aria-labelledby="upcoming">
            <h2 id="upcoming" className="font-display text-2xl font-medium">Current &amp; upcoming</h2>
            {upcoming.length === 0 ? (
              <EmptyState
                className="mt-5"
                icon={Bike}
                title="No upcoming rentals"
                description="Bookings you make while signed in appear here automatically."
                action={<Link href="/scooters" className={cn(buttonVariants(), "rounded-full px-4")}>Browse scooters</Link>}
              />
            ) : (
              <ul className="mt-5 space-y-3">{upcoming.map((b) => <BookingRow key={b.id} b={b} />)}</ul>
            )}
          </section>
          {past.length > 0 && (
            <section aria-labelledby="past">
              <h2 id="past" className="font-display text-2xl font-medium">Past bookings</h2>
              <ul className="mt-5 space-y-3">{past.map((b) => <BookingRow key={b.id} b={b} />)}</ul>
            </section>
          )}
          <p className="text-sm text-muted-foreground">
            Booked without signing in? Those bookings aren&apos;t linked to this account — track them on{" "}
            <Link href="/my-booking" className="font-semibold text-primary hover:underline">My Booking</Link> with the reference and mobile number.
          </p>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-28 lg:self-start">
          <section className="rounded-[1.5rem] border bg-card p-6" aria-labelledby="profile">
            <h2 id="profile" className="font-display text-xl font-medium">Profile</h2>
            <dl className="mt-4 space-y-3 text-sm">
              <div className="flex gap-3"><User className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden /><div><dt className="sr-only">Name</dt><dd>{user.profile.full_name || "—"}</dd></div></div>
              <div className="flex gap-3"><Mail className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden /><div><dt className="sr-only">Email</dt><dd className="break-all">{user.email ?? "—"}</dd></div></div>
              <div className="flex gap-3"><Phone className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden /><div><dt className="sr-only">Mobile</dt><dd>{formatPhone(user.profile.phone)}</dd></div></div>
            </dl>
            <p className="mt-5 border-t pt-4 text-xs text-muted-foreground">Need to change your details? Message us and we&apos;ll update them.</p>
          </section>
          <section className="rounded-[1.5rem] border bg-card p-6 text-sm">
            <p className="font-semibold">{bookings.length} booking{bookings.length === 1 ? "" : "s"} in total</p>
            <p className="mt-1 text-muted-foreground">Your full booking history stays available here.</p>
          </section>
        </aside>
      </div>
    </div>
  );
}
