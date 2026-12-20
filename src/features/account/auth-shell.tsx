import Link from "next/link";
import { BadgeCheck, CalendarCheck, MessageCircle } from "lucide-react";

/** Two-column frame for the customer sign-in / sign-up pages. */
export function AuthShell({ title, lead, children, notice }: { title: string; lead: string; children: React.ReactNode; notice?: React.ReactNode }) {
  return (
    <div className="container-page grid gap-10 pt-28 pb-20 sm:pt-36 lg:grid-cols-[1fr_minmax(0,480px)] lg:items-start lg:gap-20">
      <div className="max-w-xl">
        <p className="eyebrow">Your account</p>
        <h1 className="mt-4 font-display text-4xl leading-[1.05] font-medium text-balance sm:text-6xl">{title}</h1>
        <p className="mt-5 text-lg text-muted-foreground">{lead}</p>
        <ul className="mt-10 hidden space-y-4 lg:block">
          {[
            { icon: CalendarCheck, text: "See all your bookings and their status in one place" },
            { icon: BadgeCheck, text: "Your details are filled in when you book while signed in" },
            { icon: MessageCircle, text: "Prefer not to sign up? Track any booking with its reference on “My Booking”" },
          ].map((i) => (
            <li key={i.text} className="flex gap-3">
              <i.icon className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
              <span className="text-muted-foreground">{i.text}</span>
            </li>
          ))}
        </ul>
        <p className="mt-8 hidden text-sm text-muted-foreground lg:block">
          Just checking a booking? <Link href="/my-booking" className="font-semibold text-primary hover:underline">Track it without an account</Link>.
        </p>
      </div>
      <div className="relative rounded-[1.75rem] border bg-card p-6 shadow-[0_30px_80px_-50px_rgba(15,75,62,0.5)] sm:p-8">
        {notice}
        {children}
      </div>
    </div>
  );
}
