"use client";

import { useState, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { Field, SimpleSelect } from "@/features/admin/content/form-kit";
import { ACTION_LABEL, ACTIONS, AUDIT_PRESETS, AUDITED_ENTITIES } from "./constants";

export interface AuditFilterValues {
  preset: string;
  entity: string;
  action: string;
  actor: string;
  from: string;
  to: string;
  q: string;
}

const ALL = "__all__";

export function AuditFilters({ values, actors }: { values: AuditFilterValues; actors: { id: string; name: string }[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, start] = useTransition();
  const [v, setV] = useState(values);

  function apply(next: AuditFilterValues) {
    const q = new URLSearchParams();
    for (const [k, val] of Object.entries(next)) if (val) q.set(k, val);
    start(() => router.push(q.size ? `${pathname}?${q.toString()}` : pathname, { scroll: false }));
  }
  const any = Object.values(values).some(Boolean);

  return (
    <div className="mb-5 space-y-3 rounded-xl border bg-card p-3 sm:p-4">
      <div className="-mx-1 flex gap-1 overflow-x-auto px-1" role="group" aria-label="Quick filters">
        {[["", "Everything"] as const, ...Object.entries(AUDIT_PRESETS).map(([k, p]) => [k, p.label] as const)].map(([k, label]) => {
          const on = values.preset === k && !values.entity;
          return (
            <button
              key={k || "all"}
              type="button"
              aria-pressed={on}
              onClick={() => {
                const next = { ...v, preset: k, entity: "" };
                setV(next);
                apply(next);
              }}
              className={cn("shrink-0 rounded-lg px-3 py-1.5 text-sm", on ? "bg-primary font-medium text-primary-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground")}
            >
              {label}
            </button>
          );
        })}
      </div>
      <form
        className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6"
        onSubmit={(e) => {
          e.preventDefault();
          apply(v);
        }}
      >
        <Field label="Record type" className="lg:col-span-1">
          <SimpleSelect
            value={v.entity || ALL}
            onChange={(x) => setV({ ...v, entity: x === ALL ? "" : x, preset: x === ALL ? v.preset : "" })}
            options={[{ value: ALL, label: "All types" }, ...AUDITED_ENTITIES.map((e) => ({ value: e.key, label: e.label }))]}
          />
        </Field>
        <Field label="Action">
          <SimpleSelect value={v.action || ALL} onChange={(x) => setV({ ...v, action: x === ALL ? "" : x })} options={[{ value: ALL, label: "Any action" }, ...ACTIONS.map((a) => ({ value: a, label: ACTION_LABEL[a] }))]} />
        </Field>
        <Field label="Changed by">
          <SimpleSelect
            value={v.actor || ALL}
            onChange={(x) => setV({ ...v, actor: x === ALL ? "" : x })}
            options={[{ value: ALL, label: "Anyone" }, { value: "system", label: "System / automatic" }, ...actors.map((a) => ({ value: a.id, label: a.name }))]}
          />
        </Field>
        <Field label="From">
          <Input type="date" value={v.from} max={v.to || undefined} onChange={(e) => setV({ ...v, from: e.target.value })} />
        </Field>
        <Field label="To">
          <Input type="date" value={v.to} min={v.from || undefined} onChange={(e) => setV({ ...v, to: e.target.value })} />
        </Field>
        <Field label="Record ID">
          <Input value={v.q} onChange={(e) => setV({ ...v, q: e.target.value.trim() })} placeholder="Exact id" />
        </Field>
        <div className="flex gap-2 sm:col-span-2 lg:col-span-6">
          <Button type="submit" disabled={pending}>
            {pending && <Loader2 className="animate-spin" />} Apply filters
          </Button>
          {any && (
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                const empty = { preset: "", entity: "", action: "", actor: "", from: "", to: "", q: "" };
                setV(empty);
                apply(empty);
              }}
            >
              <X /> Clear
            </Button>
          )}
        </div>
      </form>
    </div>
  );
}
