import type { Metadata } from "next";
import Link from "next/link";
import { getSiteSettings } from "@/features/site/queries";
import { Reveal } from "@/components/site/motion";
import { PageIntro, Paragraphs } from "@/features/explore/editorial";
import { formatDate } from "@/lib/format";

export const revalidate = 60;

export const metadata: Metadata = {
  title: "Rental terms & cancellation policy",
  description: "Rental terms, cancellation policy, payment and balance policy, and required documents for renting a scooter with Gokarna Ride in Gokarna.",
  alternates: { canonical: "/terms" },
  openGraph: { title: "Rental terms · Gokarna Ride", url: "/terms" },
};

const EMPTY = "This section is being finalised by our team. Please ask us if you need details before booking.";

export default async function TermsPage() {
  const s = await getSiteSettings();
  const sections = [
    { id: "rental-terms", title: "Rental terms", text: s.rental_terms },
    { id: "documents", title: "Required documents", text: s.required_documents },
    { id: "payment", title: "Payment & balance policy", text: s.balance_policy },
    { id: "cancellation", title: "Cancellation policy", text: s.cancellation_policy },
    { id: "pickup", title: "Pickup", text: s.pickup_instructions },
    { id: "return", title: "Return", text: s.return_instructions },
  ];

  return (
    <>
      <PageIntro eyebrow="The fine print" title="Rental terms" lead={`The terms that apply to every rental with ${s.business_name}. By requesting a booking you agree to them.`} />
      <div className="container-page grid gap-10 pb-24 lg:grid-cols-[220px_1fr] lg:gap-16">
        <nav aria-label="Sections" className="lg:sticky lg:top-28 lg:self-start">
          <ol className="flex flex-wrap gap-2 text-sm lg:flex-col lg:gap-1">
            {sections.map((sec, i) => (
              <li key={sec.id}>
                <a href={`#${sec.id}`} className="block rounded-full border bg-card px-3.5 py-1.5 hover:border-primary/40 lg:rounded-lg lg:border-transparent lg:bg-transparent lg:px-3 lg:hover:bg-muted">
                  <span className="mr-2 text-muted-foreground tabular">{String(i + 1).padStart(2, "0")}</span>
                  {sec.title}
                </a>
              </li>
            ))}
          </ol>
        </nav>
        <div className="max-w-3xl min-w-0 space-y-12">
          {sections.map((sec, i) => (
            <Reveal as="section" key={sec.id} id={sec.id} className="scroll-mt-28 border-t pt-8 first:border-t-0 first:pt-0">
              <p className="text-sm text-muted-foreground tabular">{String(i + 1).padStart(2, "0")}</p>
              <h2 className="mt-1 font-display text-2xl font-medium sm:text-3xl">{sec.title}</h2>
              <Paragraphs text={sec.text} empty={EMPTY} className="mt-4 text-lg leading-relaxed text-foreground/85" />
            </Reveal>
          ))}
          <p className="border-t pt-8 text-sm text-muted-foreground">
            Last updated {formatDate(s.updated_at)}. Questions? <Link href="/contact" className="font-semibold text-primary underline-offset-4 hover:underline">Contact us</Link> or read the <Link href="/faq" className="font-semibold text-primary underline-offset-4 hover:underline">FAQ</Link>.
          </p>
        </div>
      </div>
    </>
  );
}
