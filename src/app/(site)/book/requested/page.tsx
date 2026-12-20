import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, BadgeCheck, CalendarCheck2, Clock4, IndianRupee, Search } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { getSiteSettings } from "@/features/site/queries";
import { whatsappLink } from "@/features/whatsapp/templates";
import { RequestedActions } from "@/features/booking/components/requested-actions";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Booking request received", robots: { index: false } };

const REF = /^GK\d{4}-[A-Z0-9]{5}$/;

export default async function RequestedPage({ searchParams }: PageProps<"/book/requested">) {
  const sp = await searchParams;
  const ref = (Array.isArray(sp.ref) ? sp.ref[0] : sp.ref)?.trim().toUpperCase() ?? "";
  if (!REF.test(ref)) notFound();
  const settings = await getSiteSettings();
  const fallbackWa = settings.whatsapp_number
    ? whatsappLink(settings.whatsapp_number, `Hi ${settings.business_name}, I just sent booking request ${ref} on your website. Please let me know once it's approved.`)
    : null;

  const steps = [
    { icon: Clock4, title: "Our team reviews your request", body: "We check the vehicle and your dates — usually quickly during shop hours." },
    { icon: IndianRupee, title: "Pay the advance by UPI", body: "Once approved, we hold the vehicle for you and share UPI details for the advance." },
    { icon: CalendarCheck2, title: "Booking confirmed", body: "After we verify your payment, your booking is confirmed and you'll get the pickup details." },
  ];

  return (
    <div className="container-page max-w-3xl pt-28 pb-24 lg:pt-36">
      <div className="flex size-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
        <BadgeCheck className="size-7" />
      </div>
      <h1 className="mt-6 font-display text-[clamp(2.2rem,5vw,3.6rem)] leading-[1.04] font-medium text-balance">Request received — thank you!</h1>

      <div className="mt-8 rounded-[1.75rem] border bg-card p-6 sm:p-8">
        <RequestedActions reference={ref} fallbackWhatsappUrl={fallbackWa} />
      </div>

      <div className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-100" role="status">
        <p className="font-semibold">Pending admin approval — your scooter is not confirmed yet.</p>
        <p className="mt-1 opacity-90">Please don&apos;t travel on the strength of this request alone. We&apos;ll contact you on the mobile number you gave us.</p>
      </div>

      <section aria-labelledby="next-title" className="mt-12">
        <h2 id="next-title" className="font-display text-2xl font-medium">
          What happens next
        </h2>
        <ol className="mt-6 space-y-4">
          {steps.map((st, i) => (
            <li key={st.title} className="flex gap-4">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-full border bg-background text-primary">
                <st.icon className="size-5" />
              </span>
              <div className="pt-1">
                <p className="font-medium">
                  <span className="text-muted-foreground">{i + 1}. </span>
                  {st.title}
                </p>
                <p className="mt-1 text-sm text-muted-foreground">{st.body}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <div className="mt-12 flex flex-col gap-3 border-t pt-8 sm:flex-row">
        <Link href={`/my-booking?ref=${encodeURIComponent(ref)}`} className={cn(buttonVariants({ variant: "outline", size: "lg" }), "h-12 rounded-full px-6")}>
          <Search className="size-4" /> Track this booking
        </Link>
        <Link href="/explore" className={cn(buttonVariants({ variant: "ghost", size: "lg" }), "h-12 rounded-full px-6")}>
          Plan your days in Gokarna <ArrowRight className="size-4" />
        </Link>
      </div>
    </div>
  );
}
