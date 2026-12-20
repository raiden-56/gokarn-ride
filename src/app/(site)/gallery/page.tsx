import type { Metadata } from "next";
import Link from "next/link";
import { ImageOff } from "lucide-react";
import { getGallery } from "@/features/site/queries";
import { EmptyState } from "@/components/shared/empty-state";
import { PageIntro, RentCta } from "@/features/explore/editorial";
import { GalleryGrid } from "./gallery-grid";

export const revalidate = 60;

export const metadata: Metadata = {
  title: "Gallery — Gokarna beaches, temple town & rides",
  description: "Photos of Gokarna's beaches, temple town, Mirjan Fort and Yana — the places you can explore with a rented scooter from Gokarna Ride.",
  alternates: { canonical: "/gallery" },
  openGraph: { title: "Gokarna in pictures", url: "/gallery" },
};

export default async function GalleryPage() {
  const items = await getGallery();
  return (
    <>
      <PageIntro eyebrow="Gallery" title="Gokarna, frame by frame" lead="Coves, cliffs, laterite walls and temple lanes — a taste of what's waiting at the end of the ride." />
      <section className="container-page pb-8">
        {items.length === 0 ? (
          <EmptyState icon={ImageOff} title="Photos coming soon" description="We're putting together our favourite shots of Gokarna." />
        ) : (
          <GalleryGrid
            items={items.map((i) => ({ id: i.id, url: i.url, caption: i.caption, category: i.category, credit: i.credit, width: i.width, height: i.height }))}
          />
        )}
        <p className="mt-10 text-sm text-muted-foreground">
          Some photos are used under Creative Commons licences — see <Link href="/credits" className="font-semibold text-primary underline-offset-4 hover:underline">photo credits</Link>.
        </p>
      </section>
      <RentCta />
    </>
  );
}
