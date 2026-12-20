"use client";

import { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { SmartImage } from "@/components/shared/smart-image";
import { cn } from "@/lib/utils";
import { isOptimizable } from "./lib";

export function VehicleGallery({ images, name }: { images: { url: string; alt: string }[]; name: string }) {
  const [active, setActive] = useState(0);
  const reduce = useReducedMotion();
  const current = images[active];

  return (
    <div className="space-y-3">
      <div className="relative aspect-[4/3] overflow-hidden rounded-[2rem] border bg-sand-deep dark:bg-muted">
        <AnimatePresence initial={false} mode="popLayout">
          <motion.div
            key={current?.url ?? "fallback"}
            className="absolute inset-0"
            initial={reduce ? false : { opacity: 0, scale: 1.03 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={reduce ? undefined : { opacity: 0 }}
            transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
          >
            <SmartImage
              src={current?.url}
              alt={current?.alt || name}
              label={name}
              fill
              priority
              unoptimized={!isOptimizable(current?.url)}
              sizes="(min-width: 1024px) 55vw, 100vw"
            />
          </motion.div>
        </AnimatePresence>
      </div>
      {images.length > 1 && (
        <div className="no-scrollbar flex gap-2 overflow-x-auto" role="group" aria-label={`${name} photos`}>
          {images.map((img, i) => (
            <button
              key={img.url + i}
              type="button"
              onClick={() => setActive(i)}
              aria-label={`Show photo ${i + 1}`}
              aria-pressed={i === active}
              className={cn(
                "relative aspect-[4/3] w-24 shrink-0 overflow-hidden rounded-xl border-2 transition outline-none focus-visible:ring-3 focus-visible:ring-ring/50 sm:w-28",
                i === active ? "border-primary" : "border-transparent opacity-70 hover:opacity-100",
              )}
            >
              <SmartImage src={img.url} alt="" fill unoptimized={!isOptimizable(img.url)} sizes="112px" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
