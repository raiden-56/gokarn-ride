"use client";

// URL-driven filter controls: each change rewrites the search params (page reset).

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState, useTransition } from "react";
import { ChevronDown, Loader2, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import type { Option } from "../types";
import { OpsSelect } from "./kit";

export function useUrlParams() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, start] = useTransition();
  function update(patch: Record<string, string | null | undefined>) {
    const next = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (v === null || v === undefined || v === "") next.delete(k);
      else next.set(k, v);
    }
    if (!("page" in patch)) next.delete("page");
    const qs = next.toString();
    start(() => router.push(qs ? `${pathname}?${qs}` : pathname, { scroll: false }));
  }
  return { params, update, pending, pathname };
}

export function FilterBar({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("mb-4 flex flex-col gap-2 rounded-xl border bg-card p-3 md:flex-row md:flex-wrap md:items-end", className)}>{children}</div>;
}

export function SearchFilter({ param = "q", placeholder = "Search…", className }: { param?: string; placeholder?: string; className?: string }) {
  const { params, update, pending } = useUrlParams();
  const [value, setValue] = useState(params.get(param) ?? "");
  return (
    <form
      className={cn("relative min-w-0 md:w-72", className)}
      onSubmit={(e) => {
        e.preventDefault();
        update({ [param]: value.trim() || null });
      }}
    >
      <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input value={value} onChange={(e) => setValue(e.target.value)} placeholder={placeholder} className="h-9 bg-background pr-8 pl-8" aria-label={placeholder} />
      {pending ? (
        <Loader2 className="absolute top-1/2 right-2.5 size-4 -translate-y-1/2 animate-spin text-muted-foreground" />
      ) : (
        value && (
          <button
            type="button"
            aria-label="Clear search"
            className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-foreground"
            onClick={() => {
              setValue("");
              update({ [param]: null });
            }}
          >
            <X className="size-3.5" />
          </button>
        )
      )}
    </form>
  );
}

export function SelectFilter({ param, options, allLabel = "All", label, className }: { param: string; options: Option[]; allLabel?: string; label?: string; className?: string }) {
  const { params, update } = useUrlParams();
  return (
    <div className={cn("min-w-0 md:w-44", className)}>
      {label && <p className="mb-1 text-[11px] text-muted-foreground">{label}</p>}
      <OpsSelect
        value={params.get(param) ?? "all"}
        ariaLabel={label ?? param}
        onValueChange={(v) => update({ [param]: v === "all" ? null : v })}
        options={[{ value: "all", label: allLabel }, ...options]}
        className="h-9"
      />
    </div>
  );
}

export function MultiFilter({ param, options, label, className }: { param: string; options: Option[]; label: string; className?: string }) {
  const { params, update } = useUrlParams();
  const selected = (params.get(param) ?? "").split(",").filter(Boolean);
  const toggle = (v: string) => {
    const next = selected.includes(v) ? selected.filter((x) => x !== v) : [...selected, v];
    update({ [param]: next.join(",") || null });
  };
  const summary = selected.length === 0 ? "All" : selected.length === 1 ? options.find((o) => o.value === selected[0])?.label ?? selected[0] : `${selected.length} selected`;
  return (
    <div className={cn("min-w-0 md:w-52", className)}>
      <p className="mb-1 text-[11px] text-muted-foreground">{label}</p>
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="outline" className="h-9 w-full justify-between bg-background font-normal" />}>
          <span className="truncate">{summary}</span>
          <ChevronDown className="size-4 text-muted-foreground" />
        </DropdownMenuTrigger>
        <DropdownMenuContent className="w-56">
          {options.map((o) => (
            <DropdownMenuCheckboxItem key={o.value} checked={selected.includes(o.value)} onCheckedChange={() => toggle(o.value)} closeOnClick={false}>
              {o.label}
            </DropdownMenuCheckboxItem>
          ))}
          {selected.length > 0 && (
            <button type="button" className="mt-1 w-full rounded-md px-2 py-1.5 text-left text-xs text-muted-foreground hover:bg-muted" onClick={() => update({ [param]: null })}>
              Clear selection
            </button>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

export function DateRangeFilter({ fromParam = "from", toParam = "to", label = "Dates" }: { fromParam?: string; toParam?: string; label?: string }) {
  const { params, update } = useUrlParams();
  return (
    <div className="min-w-0">
      <p className="mb-1 text-[11px] text-muted-foreground">{label}</p>
      <div className="flex items-center gap-1.5">
        <Input type="date" className="h-9 bg-background md:w-36" value={params.get(fromParam) ?? ""} onChange={(e) => update({ [fromParam]: e.target.value || null })} aria-label="From date" />
        <span className="text-xs text-muted-foreground">to</span>
        <Input type="date" className="h-9 bg-background md:w-36" value={params.get(toParam) ?? ""} onChange={(e) => update({ [toParam]: e.target.value || null })} aria-label="To date" />
      </div>
    </div>
  );
}

export function ClearFilters({ keep = [] }: { keep?: string[] }) {
  const { params, pathname } = useUrlParams();
  const active = [...params.keys()].filter((k) => !keep.includes(k) && k !== "page");
  if (active.length === 0) return null;
  const next = new URLSearchParams();
  for (const k of keep) {
    const v = params.get(k);
    if (v) next.set(k, v);
  }
  const qs = next.toString();
  return (
    <Link href={qs ? `${pathname}?${qs}` : pathname} className="inline-flex h-9 items-center gap-1 self-end rounded-lg px-2 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground">
      <X className="size-3.5" /> Clear filters
    </Link>
  );
}

export function Pagination({ page, pageSize, total }: { page: number; pageSize: number; total: number }) {
  const { update } = useUrlParams();
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (total <= pageSize) return <p className="mt-3 text-xs text-muted-foreground">{total} result{total === 1 ? "" : "s"}</p>;
  return (
    <div className="mt-4 flex items-center justify-between gap-3 text-sm">
      <p className="text-xs text-muted-foreground">
        {(page - 1) * pageSize + 1}–{Math.min(total, page * pageSize)} of {total}
      </p>
      <div className="flex items-center gap-2">
        <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => update({ page: String(page - 1) })}>
          Previous
        </Button>
        <span className="text-xs tabular text-muted-foreground">
          {page} / {pages}
        </span>
        <Button variant="outline" size="sm" disabled={page >= pages} onClick={() => update({ page: String(page + 1) })}>
          Next
        </Button>
      </div>
    </div>
  );
}

/** Pill tabs that set one param. */
export function ParamTabs({ param, options, defaultValue }: { param: string; options: (Option & { count?: number })[]; defaultValue: string }) {
  const { params, update } = useUrlParams();
  const current = params.get(param) ?? defaultValue;
  return (
    <div className="no-scrollbar -mx-1 flex gap-1 overflow-x-auto px-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => update({ [param]: o.value === defaultValue ? null : o.value })}
          className={cn(
            "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-sm transition-colors",
            current === o.value ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:bg-muted",
          )}
        >
          {o.label}
          {o.count !== undefined && <span className={cn("rounded-full px-1.5 text-[11px] tabular", current === o.value ? "bg-primary-foreground/20" : "bg-muted text-muted-foreground")}>{o.count}</span>}
        </button>
      ))}
    </div>
  );
}
