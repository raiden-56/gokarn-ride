import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight, GitCompareArrows, X } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { SmartImage } from "@/components/shared/smart-image";
import { Reveal } from "@/components/site/motion";
import { getVehicles, type VehicleListItem } from "@/features/site/queries";
import { availabilityText, isOptimizable, rateHint } from "@/features/fleet-public/lib";
import { vehicleSpecs } from "@/features/fleet-public/vehicle-details";
import { formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Compare scooters",
  description: "Compare scooters and motorcycles side by side — engine, comfort, today's rate and deposit.",
  robots: { index: false },
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface Row {
  key: string;
  label: string;
  values: React.ReactNode[];
}

function buildRows(list: VehicleListItem[]): Row[] {
  const price: Row[] = [
    {
      key: "today",
      label: "Today's daily rate",
      values: list.map((v) => (
        <span key={v.id}>
          <span className="font-display text-xl font-semibold text-primary tabular">{formatINR(v.today_rate)}</span>
          {rateHint(v.today_category) && <span className="block text-xs font-semibold text-coral">{rateHint(v.today_category)}</span>}
        </span>
      )),
    },
    { key: "deposit", label: "Refundable deposit", values: list.map((v) => formatINR(v.security_deposit)) },
    { key: "weekly", label: "7-day package", values: list.map((v) => (v.weekly_rate ? formatINR(v.weekly_rate) : "—")) },
    { key: "monthly", label: "30-day package", values: list.map((v) => (v.monthly_rate ? formatINR(v.monthly_rate) : "—")) },
    { key: "avail", label: "Available today", values: list.map((v) => availabilityText(v.available_now, v.total_units).text) },
  ];
  // union of spec keys, in first-seen order
  const specMaps = list.map((v) => new Map(vehicleSpecs(v).map((s) => [s.key, s])));
  const keys: { key: string; label: string }[] = [];
  for (const m of specMaps) for (const s of m.values()) if (!keys.some((k) => k.key === s.key)) keys.push({ key: s.key, label: s.label });
  const specs: Row[] = keys.map((k) => ({ key: k.key, label: k.label, values: specMaps.map((m) => m.get(k.key)?.value ?? "—") }));
  const features: Row = {
    key: "features",
    label: "Features",
    values: list.map((v) =>
      v.features.length ? (
        <ul key={v.id} className="space-y-1 text-sm">
          {v.features.map((f) => (
            <li key={f}>· {f}</li>
          ))}
        </ul>
      ) : (
        "—"
      ),
    ),
  };
  return [...price, ...specs, features];
}

export default async function ComparePage({ searchParams }: PageProps<"/compare">) {
  const sp = await searchParams;
  const raw = Array.isArray(sp.ids) ? sp.ids.join(",") : (sp.ids ?? "");
  const ids = [...new Set(raw.split(",").map((s) => s.trim()).filter((s) => UUID.test(s)))].slice(0, 3);
  const all = ids.length ? await getVehicles() : [];
  const list = ids.map((id) => all.find((v) => v.id === id)).filter((v): v is VehicleListItem => Boolean(v));
  const rows = buildRows(list);
  const without = (id: string) => {
    const rest = list.filter((v) => v.id !== id).map((v) => v.id);
    return rest.length ? `/compare?ids=${rest.join(",")}` : "/scooters";
  };

  return (
    <div className="container-page pt-28 pb-24 lg:pt-36">
      <Reveal>
        <p className="eyebrow">Compare</p>
        <h1 className="mt-3 font-display text-[clamp(2.2rem,5vw,3.8rem)] leading-[1.04] font-medium text-balance">Side by side, honestly.</h1>
        <p className="mt-4 max-w-xl text-muted-foreground">Today&apos;s live rates, deposits and specs. Your final quote is itemised for your exact dates.</p>
      </Reveal>

      {list.length === 0 ? (
        <EmptyState
          className="mt-12"
          icon={GitCompareArrows}
          title="Nothing to compare yet"
          description="Tick “Add to compare” on up to three vehicles in our fleet, then open the comparison."
          action={
            <Link href="/scooters" className={cn(buttonVariants(), "rounded-full px-5")}>
              Browse the fleet
            </Link>
          }
        />
      ) : (
        <>
          {/* Mobile: stacked cards */}
          <ul className="mt-10 space-y-6 md:hidden">
            {list.map((v, idx) => (
              <li key={v.id} className="overflow-hidden rounded-[1.75rem] border bg-card">
                <div className="relative aspect-[16/10] bg-sand-deep dark:bg-muted">
                  <SmartImage src={v.images[0]?.url} alt={v.images[0]?.alt || v.name} label={v.name} fill unoptimized={!isOptimizable(v.images[0]?.url)} sizes="100vw" />
                  <Link href={without(v.id)} aria-label={`Remove ${v.name} from comparison`} className="absolute top-3 right-3 flex size-9 items-center justify-center rounded-full bg-background/90 shadow">
                    <X className="size-4" />
                  </Link>
                </div>
                <div className="p-5">
                  <p className="text-xs text-muted-foreground">{v.brand}</p>
                  <h2 className="font-display text-2xl font-medium">{v.name}</h2>
                  <dl className="mt-4 divide-y text-sm">
                    {rows.map((r) => (
                      <div key={r.key} className="flex items-start justify-between gap-4 py-2.5">
                        <dt className="text-muted-foreground">{r.label}</dt>
                        <dd className="text-right font-medium">{r.values[idx]}</dd>
                      </div>
                    ))}
                  </dl>
                  <div className="mt-5 flex gap-2">
                    <Link href={`/scooters/${v.slug}`} className={cn(buttonVariants({ variant: "outline" }), "h-11 flex-1 rounded-full")}>
                      Details
                    </Link>
                    <Link href={`/book/${v.slug}`} className={cn(buttonVariants(), "h-11 flex-1 rounded-full")}>
                      Book now
                    </Link>
                  </div>
                </div>
              </li>
            ))}
          </ul>

          {/* Tablet & desktop: table */}
          <div className="mt-12 hidden overflow-x-auto rounded-[1.75rem] border bg-card md:block">
            <table className="w-full min-w-[640px] table-fixed border-collapse text-sm">
              <caption className="sr-only">Vehicle comparison</caption>
              <thead>
                <tr>
                  <th scope="col" className="w-[22%] p-5 text-left align-bottom text-xs font-semibold text-muted-foreground">
                    {list.length < 3 && (
                      <Link href="/scooters" className="font-medium text-primary underline-offset-4 hover:underline">
                        + Add another
                      </Link>
                    )}
                  </th>
                  {list.map((v) => (
                    <th key={v.id} scope="col" className="p-5 text-left align-top font-normal">
                      <div className="relative aspect-[4/3] overflow-hidden rounded-2xl bg-sand-deep dark:bg-muted">
                        <SmartImage src={v.images[0]?.url} alt={v.images[0]?.alt || v.name} label={v.name} fill unoptimized={!isOptimizable(v.images[0]?.url)} sizes="(min-width: 1280px) 320px, 28vw" />
                        <Link href={without(v.id)} aria-label={`Remove ${v.name} from comparison`} className="absolute top-2.5 right-2.5 flex size-8 items-center justify-center rounded-full bg-background/90 shadow hover:bg-background">
                          <X className="size-4" />
                        </Link>
                      </div>
                      <p className="mt-4 text-xs text-muted-foreground">{v.brand}</p>
                      <p className="font-display text-xl leading-tight font-medium text-foreground">{v.name}</p>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={r.key} className={cn(i % 2 === 0 && "bg-muted/40")}>
                    <th scope="row" className="px-5 py-3.5 text-left align-top font-medium text-muted-foreground">
                      {r.label}
                    </th>
                    {r.values.map((val, k) => (
                      <td key={k} className="px-5 py-3.5 align-top">
                        {val}
                      </td>
                    ))}
                  </tr>
                ))}
                <tr>
                  <td />
                  {list.map((v) => (
                    <td key={v.id} className="px-5 pt-4 pb-6">
                      <div className="flex flex-col gap-2 lg:flex-row">
                        <Link href={`/scooters/${v.slug}`} className={cn(buttonVariants({ variant: "outline" }), "h-10 flex-1 rounded-full")}>
                          Details
                        </Link>
                        <Link href={`/book/${v.slug}`} className={cn(buttonVariants(), "h-10 flex-1 rounded-full")}>
                          Book <ArrowUpRight className="size-4" />
                        </Link>
                      </div>
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
