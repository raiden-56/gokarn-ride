import type { Metadata } from "next";
import Image from "next/image";
import { ExternalLink } from "lucide-react";
import { getDestinations, getGallery } from "@/features/site/queries";
import { Reveal } from "@/components/site/motion";
import { PageIntro } from "@/features/explore/editorial";
import { creditTitle, getPhotoCredits, type PhotoCredit } from "@/features/explore/credits";

export const revalidate = 60;

export const metadata: Metadata = {
  title: "Photo credits",
  description: "Attribution for the photographs used on the Gokarna Ride website, many shared under Creative Commons licences via Wikimedia Commons.",
  alternates: { canonical: "/credits" },
};

const FOLDER_LABEL: Record<string, string> = {
  hero: "Homepage & page headers",
  destinations: "Destination guides",
  gallery: "Gallery",
  fleet: "Fleet",
};

function licenceUrl(license: string): string | null {
  const l = license.trim().toUpperCase();
  if (l === "CC0" || l.startsWith("CC0")) return "https://creativecommons.org/publicdomain/zero/1.0/";
  if (l.includes("PUBLIC DOMAIN")) return "https://creativecommons.org/publicdomain/mark/1.0/";
  const m = l.match(/^CC (BY(?:-SA|-ND|-NC|-NC-SA|-NC-ND)?) (\d\.\d)/);
  return m ? `https://creativecommons.org/licenses/${m[1].toLowerCase()}/${m[2]}/` : null;
}

function folderOf(file: string) {
  return file.split("/").filter(Boolean)[1] ?? "other";
}

export default async function CreditsPage() {
  const [credits, destinations, gallery] = await Promise.all([getPhotoCredits(), getDestinations(), getGallery()]);
  const bundled = new Set(credits.map((c) => c.file));

  const groups = new Map<string, PhotoCredit[]>();
  for (const c of credits) {
    const f = folderOf(c.file);
    groups.set(f, [...(groups.get(f) ?? []), c]);
  }
  const order = ["hero", "destinations", "gallery", "fleet"];
  const rank = (f: string) => (order.includes(f) ? order.indexOf(f) : order.length);
  const sortedGroups = [...groups.entries()].sort((a, b) => rank(a[0]) - rank(b[0]));

  // Images managed in the admin panel that aren't part of the bundled set
  const extra = [
    ...destinations.filter((d) => d.hero_image_url && d.hero_image_credit && !bundled.has(d.hero_image_url)).map((d) => ({ key: `d-${d.id}`, what: d.name, credit: d.hero_image_credit })),
    ...gallery.filter((g) => g.credit && !bundled.has(g.url)).map((g) => ({ key: `g-${g.id}`, what: g.caption || "Gallery photo", credit: g.credit })),
  ];

  return (
    <>
      <PageIntro
        eyebrow="Attribution"
        title="Photo credits"
        lead="Many of the photographs on this site were shared by their photographers under Creative Commons licences. Thank you to each of them. Images are used unmodified except for resizing and cropping."
      />
      <div className="container-page space-y-16 pb-24">
        {sortedGroups.map(([folder, items]) => (
          <Reveal as="section" key={folder}>
            <h2 className="font-display text-2xl font-medium sm:text-3xl">{FOLDER_LABEL[folder] ?? folder}</h2>
            <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {items.map((c) => {
                const lic = licenceUrl(c.license);
                return (
                  <li key={c.file} className="flex gap-4 rounded-2xl border bg-card p-3">
                    <div className="relative size-20 shrink-0 overflow-hidden rounded-xl bg-muted">
                      <Image src={c.file} alt="" fill sizes="80px" className="object-cover" />
                    </div>
                    <div className="min-w-0 py-0.5 text-sm">
                      <p className="line-clamp-2 font-medium" title={creditTitle(c)}>{creditTitle(c)}</p>
                      <p className="mt-1 text-muted-foreground">by {c.artist}</p>
                      <p className="mt-1 flex flex-wrap gap-x-3 text-xs">
                        {lic ? (
                          <a href={lic} target="_blank" rel="noreferrer license" className="font-semibold text-primary underline-offset-4 hover:underline">{c.license}</a>
                        ) : (
                          <span className="font-semibold">{c.license}</span>
                        )}
                        {c.page && (
                          <a href={c.page} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
                            Source <ExternalLink className="size-3" aria-hidden />
                          </a>
                        )}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          </Reveal>
        ))}

        {extra.length > 0 && (
          <Reveal as="section">
            <h2 className="font-display text-2xl font-medium sm:text-3xl">Other credited photos</h2>
            <ul className="mt-6 divide-y rounded-2xl border bg-card">
              {extra.map((e) => (
                <li key={e.key} className="flex flex-wrap justify-between gap-2 px-5 py-3.5 text-sm">
                  <span className="font-medium">{e.what}</span>
                  <span className="text-muted-foreground">{e.credit}</span>
                </li>
              ))}
            </ul>
          </Reveal>
        )}

        {sortedGroups.length === 0 && extra.length === 0 && (
          <p className="text-muted-foreground">All photographs on this site are our own unless stated otherwise.</p>
        )}

        <p className="max-w-3xl border-t pt-8 text-sm text-muted-foreground">
          If you are the author of a photo shown here and the attribution is incorrect, please contact us and we&apos;ll correct it promptly. Photos without a credit are our own.
        </p>
      </div>
    </>
  );
}
