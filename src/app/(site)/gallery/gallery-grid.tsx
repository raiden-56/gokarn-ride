"use client";

import Image from "next/image";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Expand, X } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

export interface GalleryItem {
  id: string;
  url: string;
  caption: string;
  category: string;
  credit: string;
  width: number | null;
  height: number | null;
}

export function GalleryGrid({ items }: { items: GalleryItem[] }) {
  const categories = useMemo(() => ["all", ...Array.from(new Set(items.map((i) => i.category).filter(Boolean)))], [items]);
  const [filter, setFilter] = useState("all");
  const [index, setIndex] = useState<number | null>(null);
  const shown = filter === "all" ? items : items.filter((i) => i.category === filter);
  const current = index !== null ? shown[index] : null;

  const go = useCallback(
    (dir: 1 | -1) => setIndex((i) => (i === null || shown.length === 0 ? i : (i + dir + shown.length) % shown.length)),
    [shown.length],
  );

  useEffect(() => {
    if (index === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") go(1);
      if (e.key === "ArrowLeft") go(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [index, go]);

  return (
    <>
      {categories.length > 2 && (
        <div role="group" aria-label="Filter photos" className="mb-8 flex flex-wrap gap-2">
          {categories.map((c) => (
            <button
              key={c}
              type="button"
              aria-pressed={filter === c}
              onClick={() => {
                setFilter(c);
                setIndex(null);
              }}
              className={cn(
                "rounded-full border px-4 py-1.5 text-sm font-medium capitalize transition-colors",
                filter === c ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:border-primary/40",
              )}
            >
              {c === "all" ? "All photos" : c}
            </button>
          ))}
        </div>
      )}

      <ul className="columns-1 gap-5 sm:columns-2 lg:columns-3 [&>li]:mb-5">
        {shown.map((item, i) => (
          <li key={item.id} className="break-inside-avoid">
            <figure className="group">
              <button
                type="button"
                onClick={() => setIndex(i)}
                className="relative block w-full overflow-hidden rounded-[1.5rem] bg-muted focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/40"
                aria-label={`Open photo: ${item.caption || "Gokarna"}`}
              >
                <Image
                  src={item.url}
                  alt={item.caption || "Photo from Gokarna"}
                  width={item.width ?? 1200}
                  height={item.height ?? 900}
                  sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
                  className="h-auto w-full transition-transform duration-[1.2s] ease-out group-hover:scale-[1.03]"
                />
                <span aria-hidden className="absolute top-3 right-3 flex size-9 items-center justify-center rounded-full bg-black/40 text-white opacity-0 backdrop-blur transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
                  <Expand className="size-4" />
                </span>
              </button>
              <figcaption className="mt-2.5 px-1">
                {item.caption && <span className="block font-display text-base">{item.caption}</span>}
                {item.credit && <span className="block text-xs text-muted-foreground">Photo: {item.credit}</span>}
              </figcaption>
            </figure>
          </li>
        ))}
      </ul>

      <Dialog open={current !== null} onOpenChange={(open) => !open && setIndex(null)}>
        <DialogContent
          showCloseButton={false}
          className="max-h-[94dvh] w-[min(96vw,1200px)] max-w-none gap-0 overflow-hidden border-0 bg-ink p-0 text-sand ring-0 sm:max-w-none"
        >
          {current && (
            <>
              <div className="relative flex h-[min(72dvh,820px)] items-center justify-center bg-black">
                <Image
                  key={current.id}
                  src={current.url}
                  alt={current.caption || "Photo from Gokarna"}
                  fill
                  sizes="96vw"
                  className="object-contain"
                />
                {shown.length > 1 && (
                  <>
                    <button type="button" onClick={() => go(-1)} aria-label="Previous photo" className="absolute top-1/2 left-3 flex size-11 -translate-y-1/2 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur hover:bg-black/70">
                      <ChevronLeft className="size-5" />
                    </button>
                    <button type="button" onClick={() => go(1)} aria-label="Next photo" className="absolute top-1/2 right-3 flex size-11 -translate-y-1/2 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur hover:bg-black/70">
                      <ChevronRight className="size-5" />
                    </button>
                  </>
                )}
                <button type="button" onClick={() => setIndex(null)} aria-label="Close" className="absolute top-3 right-3 flex size-10 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur hover:bg-black/70">
                  <X className="size-5" />
                </button>
              </div>
              <div className="flex flex-wrap items-baseline justify-between gap-3 px-5 py-4">
                <div className="min-w-0">
                  <DialogTitle className="font-display text-lg text-sand">{current.caption || "Gokarna"}</DialogTitle>
                  <DialogDescription className="mt-1 text-xs text-sand/65">
                    {current.credit ? `Photo: ${current.credit}` : "Photo"} · Use ← → to browse
                  </DialogDescription>
                </div>
                <span className="text-xs text-sand/60 tabular">
                  {(index ?? 0) + 1} / {shown.length}
                </span>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
