import type { Metadata } from "next";
import Link from "next/link";
import { HelpCircle } from "lucide-react";
import { getFaqs, getSiteSettings } from "@/features/site/queries";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { EmptyState } from "@/components/shared/empty-state";
import { Reveal } from "@/components/site/motion";
import { PageIntro, RentCta } from "@/features/explore/editorial";
import { whatsappLink } from "@/features/whatsapp/templates";

export const revalidate = 60;

export const metadata: Metadata = {
  title: "FAQ — renting a scooter in Gokarna",
  description: "Answers about documents, driving licences, helmets, fuel, deposits, late returns, extensions, cancellations and hotel delivery for scooter rental in Gokarna.",
  alternates: { canonical: "/faq" },
  openGraph: { title: "Scooter rental FAQ · Gokarna Ride", url: "/faq" },
};

const CATEGORY_LABEL: Record<string, string> = {
  documents: "Documents & licence",
  rental: "During your rental",
  payments: "Payments, deposits & cancellations",
  delivery: "Pickup & delivery",
  support: "Help & support",
  booking: "Booking",
  general: "General",
};

const label = (c: string) => CATEGORY_LABEL[c] ?? c.charAt(0).toUpperCase() + c.slice(1).replace(/_/g, " ");
const slugify = (c: string) => `faq-${c.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;

export default async function FaqPage() {
  const [faqs, s] = await Promise.all([getFaqs(), getSiteSettings()]);
  const groups = new Map<string, typeof faqs>();
  for (const f of faqs) {
    const key = f.category || "general";
    groups.set(key, [...(groups.get(key) ?? []), f]);
  }

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((f) => ({ "@type": "Question", name: f.question, acceptedAnswer: { "@type": "Answer", text: f.answer } })),
  };

  return (
    <>
      {faqs.length > 0 && (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      )}
      <PageIntro eyebrow="FAQ" title="Good questions, straight answers" lead="Everything riders usually ask before booking a scooter in Gokarna. Can't find yours? Message us." />

      <section className="container-page grid gap-10 pb-16 lg:grid-cols-[240px_1fr] lg:gap-16">
        {groups.size > 1 && (
          <nav aria-label="FAQ topics" className="lg:sticky lg:top-28 lg:self-start">
            <ul className="flex flex-wrap gap-2 lg:flex-col lg:gap-1">
              {[...groups.keys()].map((c) => (
                <li key={c}>
                  <a href={`#${slugify(c)}`} className="block rounded-full border bg-card px-4 py-2 text-sm font-medium transition-colors hover:border-primary/40 lg:rounded-xl lg:border-transparent lg:bg-transparent lg:px-3 lg:hover:bg-muted">
                    {label(c)}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        )}
        <div className="min-w-0 space-y-14">
          {faqs.length === 0 && <EmptyState icon={HelpCircle} title="FAQs coming soon" description="In the meantime, ask us anything on WhatsApp or by phone." />}
          {[...groups.entries()].map(([cat, items]) => (
            <Reveal as="section" key={cat} className="scroll-mt-28" id={slugify(cat)}>
              <h2 className="font-display text-2xl font-medium sm:text-3xl">{label(cat)}</h2>
              <Accordion className="mt-5 rounded-[1.5rem] border bg-card px-5 sm:px-7">
                {items.map((f) => (
                  <AccordionItem key={f.id} value={f.id}>
                    <AccordionTrigger className="py-5 text-base font-semibold hover:no-underline sm:text-lg">{f.question}</AccordionTrigger>
                    <AccordionContent className="pb-5 text-base text-muted-foreground">
                      <p className="whitespace-pre-line">{f.answer}</p>
                    </AccordionContent>
                  </AccordionItem>
                ))}
              </Accordion>
            </Reveal>
          ))}
          <div className="rounded-[1.5rem] border border-dashed p-6 text-muted-foreground">
            Still have a question?{" "}
            {s.whatsapp_number && (
              <>
                <a className="font-semibold text-primary underline-offset-4 hover:underline" href={whatsappLink(s.whatsapp_number, `Hi ${s.business_name}, I have a question:`)} target="_blank" rel="noreferrer">WhatsApp us</a>
                {" or "}
              </>
            )}
            <Link className="font-semibold text-primary underline-offset-4 hover:underline" href="/contact">send a message</Link>. Read the full <Link className="font-semibold text-primary underline-offset-4 hover:underline" href="/terms">rental terms</Link>.
          </div>
        </div>
      </section>
      <RentCta />
    </>
  );
}
