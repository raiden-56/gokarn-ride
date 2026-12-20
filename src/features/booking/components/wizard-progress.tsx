"use client";

import { Check } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { cn } from "@/lib/utils";
import { STEPS } from "./wizard-model";

/** Animated step indicator. Steps already reached are clickable. */
export function WizardProgress({ step, reached, onSelect }: { step: number; reached: number; onSelect: (i: number) => void }) {
  const reduce = useReducedMotion();
  const pct = (step / (STEPS.length - 1)) * 100;
  return (
    <nav aria-label="Booking steps" className="mb-8">
      {/* compact (mobile) */}
      <div className="sm:hidden">
        <div className="flex items-baseline justify-between text-sm">
          <p className="font-medium">
            <span className="text-muted-foreground">Step {step + 1} of {STEPS.length} · </span>
            {STEPS[step].title}
          </p>
        </div>
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted">
          <motion.div
            className="h-full rounded-full bg-primary"
            initial={false}
            animate={{ width: `${((step + 1) / STEPS.length) * 100}%` }}
            transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 160, damping: 26 }}
          />
        </div>
      </div>

      {/* full (tablet & desktop) */}
      <div className="relative hidden sm:block">
        <div className="absolute top-4 right-[10%] left-[10%] h-0.5 rounded-full bg-muted" aria-hidden>
          <motion.div
            className="h-full rounded-full bg-primary"
            initial={false}
            animate={{ width: `${pct}%` }}
            transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 140, damping: 24 }}
          />
        </div>
        <ol className="relative grid grid-cols-5">
        {STEPS.map((st, i) => {
          const done = i < step;
          const current = i === step;
          const clickable = i <= reached && !current;
          return (
            <li key={st.key} className="relative flex flex-col items-center">
              <button
                type="button"
                onClick={() => clickable && onSelect(i)}
                disabled={!clickable}
                aria-current={current ? "step" : undefined}
                className={cn(
                  "group flex flex-col items-center gap-2 rounded-xl px-2 outline-none focus-visible:ring-3 focus-visible:ring-ring/40",
                  clickable ? "cursor-pointer" : "cursor-default",
                )}
              >
                <span
                  className={cn(
                    "relative z-10 flex size-8 items-center justify-center rounded-full border-2 text-xs font-semibold transition-colors duration-300",
                    done && "border-primary bg-primary text-primary-foreground",
                    current && "border-primary bg-background text-primary shadow-[0_0_0_5px_color-mix(in_oklab,var(--primary)_15%,transparent)]",
                    !done && !current && "border-border bg-background text-muted-foreground",
                  )}
                >
                  {done ? <Check className="size-4" /> : i + 1}
                </span>
                <span className={cn("text-xs font-medium", current ? "text-foreground" : "text-muted-foreground", clickable && "group-hover:text-foreground")}>{st.short}</span>
              </button>
            </li>
          );
        })}
        </ol>
      </div>
    </nav>
  );
}
