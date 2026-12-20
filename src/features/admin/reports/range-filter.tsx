"use client";

import { useState, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { CalendarRange, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { PRESETS, type Preset } from "./range";

/** Date-range presets (IST business days) + custom range, stored in the URL. */
export function RangeFilter({ preset, fromKey, toKey, label }: { preset: Preset; fromKey: string; toKey: string; label: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, start] = useTransition();
  const [custom, setCustom] = useState(preset === "custom");
  const [from, setFrom] = useState(fromKey);
  const [to, setTo] = useState(toKey);

  function go(p: Preset, f?: string, t?: string) {
    const q = new URLSearchParams({ preset: p });
    if (p === "custom" && f && t) {
      q.set("from", f);
      q.set("to", t);
    }
    start(() => router.push(`${pathname}?${q.toString()}`, { scroll: false }));
  }

  return (
    <div className="mb-6 space-y-3 rounded-xl border bg-card p-3 sm:p-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="-mx-1 flex gap-1 overflow-x-auto px-1" role="group" aria-label="Date range">
          {PRESETS.map((p) => {
            const on = p.key === "custom" ? custom : !custom && preset === p.key;
            return (
              <button
                key={p.key}
                type="button"
                aria-pressed={on}
                onClick={() => {
                  if (p.key === "custom") setCustom(true);
                  else {
                    setCustom(false);
                    go(p.key);
                  }
                }}
                className={cn("shrink-0 rounded-lg px-3 py-1.5 text-sm transition-colors", on ? "bg-primary font-medium text-primary-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground")}
              >
                {p.label}
              </button>
            );
          })}
        </div>
        <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
          {pending ? <Loader2 className="size-4 animate-spin" /> : <CalendarRange className="size-4" />}
          <span className="font-medium text-foreground">{label}</span> · India time
        </p>
      </div>
      {custom && (
        <form
          className="flex flex-col gap-2 sm:flex-row sm:items-end"
          onSubmit={(e) => {
            e.preventDefault();
            go("custom", from, to);
          }}
        >
          <label className="space-y-1 text-xs text-muted-foreground">
            From
            <Input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} required />
          </label>
          <label className="space-y-1 text-xs text-muted-foreground">
            To
            <Input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} required />
          </label>
          <Button type="submit" disabled={pending || !from || !to}>
            Apply
          </Button>
        </form>
      )}
    </div>
  );
}
