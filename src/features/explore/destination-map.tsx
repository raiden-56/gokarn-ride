"use client";

import Link from "next/link";
import { useId, useMemo, useRef, useState } from "react";
import { ArrowUpRight, Map as MapIcon, Store, ZoomIn, ZoomOut } from "lucide-react";
import { cn } from "@/lib/utils";
import type { AccessType } from "@/types/db";
import { ACCESS_GROUP, ACCESS_GROUP_META, accessMeta, formatKm, type AccessGroup } from "./access";

export interface MapDestination {
  slug: string;
  name: string;
  tagline: string;
  category: string;
  lat: number;
  lng: number;
  access_type: AccessType;
  distance_km: number | null;
  travel_time: string;
  map_url: string;
  number: number;
}

export interface MapShop {
  name: string;
  address: string;
  lat: number;
  lng: number;
  mapUrl: string;
}

type View = "coast" | "region";
type Pt = { x: number; y: number };

const W = 1000;
const H = 1000;
const COAST_RADIUS_KM = 12;

function haversineKm(aLat: number, aLng: number, bLat: number, bLng: number) {
  const R = 6371;
  const dLat = ((bLat - aLat) * Math.PI) / 180;
  const dLng = ((bLng - aLng) * Math.PI) / 180;
  const s = Math.sin(dLat / 2) ** 2 + Math.cos((aLat * Math.PI) / 180) * Math.cos((bLat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

/** Equirectangular projection fitted (aspect preserved) into the W×H box. */
function makeProjection(points: { lat: number; lng: number }[], pad: number) {
  const lats = points.map((p) => p.lat);
  const lngs = points.map((p) => p.lng);
  const minLat = Math.min(...lats), maxLat = Math.max(...lats);
  const minLng = Math.min(...lngs), maxLng = Math.max(...lngs);
  const k = Math.cos((((minLat + maxLat) / 2) * Math.PI) / 180);
  const spanX = Math.max((maxLng - minLng) * k, 0.004);
  const spanY = Math.max(maxLat - minLat, 0.004);
  const scale = Math.min((W * (1 - 2 * pad)) / spanX, (H * (1 - 2 * pad)) / spanY);
  const cx = ((minLng + maxLng) / 2) * k;
  const cy = (minLat + maxLat) / 2;
  const project = (lat: number, lng: number): Pt => ({ x: W / 2 + (lng * k - cx) * scale, y: H / 2 - (lat - cy) * scale });
  const unproject = (p: Pt) => ({ lat: cy - (p.y - H / 2) / scale, lng: (cx + (p.x - W / 2) / scale) / k });
  return { project, unproject, scale };
}

/** Catmull-Rom spline through points as an SVG cubic path (without the initial M). */
function smooth(points: Pt[]): string {
  let d = "";
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i - 1] ?? points[i];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2] ?? p2;
    const c1 = { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 };
    const c2 = { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 };
    d += ` C ${c1.x.toFixed(1)} ${c1.y.toFixed(1)}, ${c2.x.toFixed(1)} ${c2.y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return d;
}

function coastline(shore: Pt[], view: View, fallbackX: number): Pt[] {
  if (view === "coast" && shore.length > 0) {
    const s = [...shore].sort((a, b) => a.y - b.y);
    const pts: Pt[] = [{ x: s[0].x - 30, y: -40 }];
    s.forEach((p, i) => {
      pts.push({ x: p.x + 4, y: p.y });
      const n = s[i + 1];
      // headland between two coves juts out to sea
      if (n) pts.push({ x: Math.min(p.x, n.x) - 55, y: (p.y + n.y) / 2 });
    });
    pts.push({ x: s[s.length - 1].x - 20, y: H + 40 });
    return pts;
  }
  const x0 = shore.length ? Math.min(...shore.map((p) => p.x)) - 14 : fallbackX;
  return Array.from({ length: 9 }, (_, i) => ({ x: x0 + Math.sin(i * 1.7) * 9 + (i / 8) * 26, y: -40 + (i * (H + 80)) / 8 }));
}

export function DestinationMap({ destinations, shop }: { destinations: MapDestination[]; shop: MapShop | null }) {
  const uid = useId();
  const [view, setView] = useState<View>("coast");
  const [active, setActive] = useState<string | null>(null);
  const [highlight, setHighlight] = useState<string | null>(null);
  const pinRefs = useRef(new Map<string, HTMLButtonElement | null>());

  const nearSlugs = useMemo(() => {
    const anchor = shop ?? (destinations[0] ? { lat: destinations[0].lat, lng: destinations[0].lng } : null);
    if (!anchor) return new Set<string>();
    return new Set(destinations.filter((d) => haversineKm(anchor.lat, anchor.lng, d.lat, d.lng) <= COAST_RADIUS_KM).map((d) => d.slug));
  }, [shop, destinations]);
  const farCount = destinations.length - nearSlugs.size;
  const hasTwoViews = nearSlugs.size > 0 && farCount > 0;
  const effectiveView: View = hasTwoViews ? view : "region";

  const geo = useMemo(() => {
    const coastPts = destinations.filter((d) => nearSlugs.has(d.slug));
    const fitPts = [
      ...(effectiveView === "coast" ? coastPts : destinations).map((d) => ({ lat: d.lat, lng: d.lng })),
      ...(shop ? [{ lat: shop.lat, lng: shop.lng }] : []),
    ];
    const proj = makeProjection(fitPts.length ? fitPts : [{ lat: 14.54, lng: 74.32 }], effectiveView === "coast" ? 0.14 : 0.1);
    const pos = new Map(destinations.map((d) => [d.slug, proj.project(d.lat, d.lng)]));
    const shore = coastPts.filter((d) => d.category === "beach").map((d) => pos.get(d.slug)!);
    const coast = coastline(shore, effectiveView, W * 0.18);
    const seaPath = `M -40 -40 L ${coast[0].x.toFixed(1)} ${coast[0].y.toFixed(1)}${smooth(coast)} L -40 ${H + 40} Z`;
    const shorePath = `M ${coast[0].x.toFixed(1)} ${coast[0].y.toFixed(1)}${smooth(coast)}`;

    // graticule
    const step = effectiveView === "coast" ? 0.01 : 0.05;
    const tl = proj.unproject({ x: 0, y: 0 });
    const br = proj.unproject({ x: W, y: H });
    const lats: number[] = [];
    for (let v = Math.ceil(br.lat / step) * step; v <= tl.lat; v += step) lats.push(Number(v.toFixed(3)));
    const lngs: number[] = [];
    for (let v = Math.ceil(tl.lng / step) * step; v <= br.lng; v += step) lngs.push(Number(v.toFixed(3)));

    // hills for far inland destinations (Western Ghats)
    const inland = effectiveView === "region" && shop ? destinations.filter((d) => d.lng - shop.lng > 0.15) : [];
    const hill = inland.length
      ? proj.project(inland.reduce((s, d) => s + d.lat, 0) / inland.length, inland.reduce((s, d) => s + d.lng, 0) / inland.length)
      : null;

    const shopPos = shop ? proj.project(shop.lat, shop.lng) : null;
    const c = coastPts.length
      ? proj.project(coastPts.reduce((s, d) => s + d.lat, 0) / coastPts.length, coastPts.reduce((s, d) => s + d.lng, 0) / coastPts.length)
      : null;
    // keep the cluster chip clear of the shop marker
    const centroid = c && shopPos && Math.abs(c.y - shopPos.y) < 90 ? { x: c.x, y: Math.min(shopPos.y + 95, H - 40) } : c;

    return { proj, pos, seaPath, shorePath, lats, lngs, hill, centroid, shopPos };
  }, [destinations, nearSlugs, effectiveView, shop]);

  const visible = destinations.filter((d) => effectiveView === "coast" ? nearSlugs.has(d.slug) : !hasTwoViews || !nearSlugs.has(d.slug));
  const groupsPresent = new Set<AccessGroup>(destinations.map((d) => ACCESS_GROUP[d.access_type]));

  const close = (focusSlug?: string) => {
    setActive(null);
    if (focusSlug) pinRefs.current.get(focusSlug)?.focus();
  };

  const placement = (p: Pt) => {
    const xp = p.x / W, yp = p.y / H;
    return cn(
      "absolute z-30 w-64",
      yp < 0.42 ? "top-full mt-3" : "bottom-full mb-3",
      xp < 0.3 ? "left-0" : xp > 0.7 ? "right-0" : "left-1/2 -translate-x-1/2",
    );
  };

  const pct = (p: Pt) => ({ left: `${(p.x / W) * 100}%`, top: `${(p.y / H) * 100}%` });

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)] lg:gap-12">
      <div>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          {hasTwoViews ? (
            <div role="group" aria-label="Map view" className="inline-flex rounded-full border bg-card p-1 text-sm">
              {(
                [
                  ["coast", "Around Gokarna", ZoomIn],
                  ["region", "Day trips inland", ZoomOut],
                ] as const
              ).map(([v, label, Icon]) => (
                <button
                  key={v}
                  type="button"
                  aria-pressed={effectiveView === v}
                  onClick={() => {
                    setView(v);
                    setActive(null);
                  }}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 font-medium transition-colors",
                    effectiveView === v ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  <Icon className="size-3.5" aria-hidden />
                  {label}
                </button>
              ))}
            </div>
          ) : (
            <span />
          )}
          <p className="text-xs text-muted-foreground">Stylised map · not to scale for navigation</p>
        </div>

        <div className="relative aspect-square w-full select-none">
          {/* map artwork */}
          <div className="absolute inset-0 overflow-hidden rounded-[2rem] border bg-[#efe6d2] dark:bg-[#1b231f]">
            <svg viewBox={`0 0 ${W} ${H}`} className="size-full" aria-hidden preserveAspectRatio="none">
              <defs>
                <pattern id={`${uid}-dots`} width="22" height="22" patternUnits="userSpaceOnUse">
                  <circle cx="2" cy="2" r="1.1" className="fill-[#d8cbb0] dark:fill-[#29342e]" />
                </pattern>
              </defs>
              <rect width={W} height={H} fill={`url(#${uid}-dots)`} />
              {geo.hill &&
                [70, 120, 170, 225, 285].map((r, i) => (
                  <path
                    key={r}
                    d={`M ${geo.hill!.x - r} ${geo.hill!.y} C ${geo.hill!.x - r} ${geo.hill!.y - r * 0.9}, ${geo.hill!.x + r * 1.1} ${geo.hill!.y - r * 1.05}, ${geo.hill!.x + r} ${geo.hill!.y} S ${geo.hill!.x - r * 0.8} ${geo.hill!.y + r * 1.1}, ${geo.hill!.x - r} ${geo.hill!.y}`}
                    fill="none"
                    strokeWidth={1.4}
                    className="stroke-[#7d9a6f]/45 dark:stroke-[#5f8a72]/35"
                    opacity={1 - i * 0.12}
                  />
                ))}
              {geo.lats.map((v) => {
                const y = geo.proj.project(v, 0).y;
                return <line key={`lat${v}`} x1={0} x2={W} y1={y} y2={y} strokeDasharray="2 8" className="stroke-[#b9a888]/50 dark:stroke-[#3b4842]" />;
              })}
              {geo.lngs.map((v) => {
                const x = geo.proj.project(0, v).x;
                return <line key={`lng${v}`} y1={0} y2={H} x1={x} x2={x} strokeDasharray="2 8" className="stroke-[#b9a888]/50 dark:stroke-[#3b4842]" />;
              })}
              <path d={geo.seaPath} className="fill-[#bcd9cf] transition-[d] duration-700 dark:fill-[#143a32]" />
              <path d={geo.shorePath} fill="none" strokeWidth={3} className="stroke-[#f6f3eb]/90 dark:stroke-[#f6f3eb]/25" />
              {[16, 34, 56].map((o, i) => (
                <path key={o} d={geo.shorePath} transform={`translate(-${o} 0)`} fill="none" strokeWidth={1.4} strokeDasharray={i === 2 ? "6 10" : undefined} className="stroke-white/60 dark:stroke-white/10" />
              ))}
              {geo.lats.slice(0, 1).map((v) => (
                <text key="lbl" x={W - 14} y={geo.proj.project(v, 0).y - 8} textAnchor="end" className="fill-[#8f805f] text-[18px] dark:fill-[#6d7a73]">
                  {v.toFixed(2)}°N
                </text>
              ))}
              <text x={60} y={H * 0.55} transform={`rotate(-90 60 ${H * 0.55})`} textAnchor="middle" className="fill-[#4f7f72] font-display text-[30px] italic tracking-[0.3em] dark:fill-[#3fa88c]/60">
                ARABIAN SEA
              </text>
              {geo.hill && (
                <text x={geo.hill.x} y={Math.min(geo.hill.y + 330, H - 30)} textAnchor="middle" className="fill-[#5c7a52] font-display text-[26px] italic dark:fill-[#7fae94]/70">
                  Western Ghats
                </text>
              )}
              {/* compass */}
              <g transform={`translate(${W - 70} 74)`}>
                <circle r="34" className="fill-[#f6f3eb]/80 stroke-[#b9a888] dark:fill-[#111714]/70 dark:stroke-[#3b4842]" strokeWidth="1.2" />
                <path d="M0 -24 L8 6 L0 0 L-8 6 Z" className="fill-[#176b59] dark:fill-[#3fa88c]" />
                <text y="24" textAnchor="middle" className="fill-[#202a26] text-[15px] font-semibold dark:fill-[#ece6d8]">N</text>
              </g>
            </svg>
          </div>

          {/* region view: coast cluster */}
          {hasTwoViews && effectiveView === "region" && geo.centroid && (
            <button
              type="button"
              onClick={() => setView("coast")}
              style={pct(geo.centroid)}
              className="absolute z-10 flex -translate-x-5 -translate-y-1/2 items-center gap-2 rounded-full bg-ink py-1.5 pr-3.5 pl-1.5 text-xs font-semibold text-sand shadow-lg ring-4 ring-sand/70 transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-primary dark:bg-sand dark:text-ink"
            >
              <span className="flex size-7 items-center justify-center rounded-full bg-gold text-ink">{nearSlugs.size}</span>
              Gokarna coast
              <ZoomIn className="size-3.5" aria-hidden />
              <span className="sr-only">— zoom in to see {nearSlugs.size} places near the town</span>
            </button>
          )}

          {/* shop marker */}
          {shop && geo.shopPos && (
            <PinShell
              id="__shop"
              uid={uid}
              active={active === "__shop"}
              onOpen={() => setActive("__shop")}
              onClose={close}
              style={pct(geo.shopPos)}
              cardClass={placement(geo.shopPos)}
              pinRefs={pinRefs}
              pin={
                <span className="flex size-9 items-center justify-center rounded-xl bg-ink text-sand shadow-lg ring-4 ring-gold/70 dark:bg-sand dark:text-ink">
                  <Store className="size-4" aria-hidden />
                </span>
              }
              label={`${shop.name} rental shop`}
              card={
                <>
                  <p className="text-xs font-semibold tracking-[0.14em] text-primary uppercase">Start here</p>
                  <p className="mt-1 font-display text-lg leading-tight">{shop.name}</p>
                  {shop.address && <p className="mt-1 text-xs text-muted-foreground">{shop.address}</p>}
                  <div className="mt-3 flex flex-wrap gap-2">
                    <a href={shop.mapUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-full bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground">
                      <MapIcon className="size-3.5" aria-hidden /> Google Maps
                    </a>
                    <Link href="/contact" className="inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-semibold">
                      Contact
                    </Link>
                  </div>
                </>
              }
            />
          )}

          {visible.map((d) => {
            const p = geo.pos.get(d.slug)!;
            const meta = accessMeta(d.access_type);
            const hot = highlight === d.slug || active === d.slug;
            return (
              <PinShell
                key={d.slug}
                id={d.slug}
                uid={uid}
                active={active === d.slug}
                onOpen={() => setActive(d.slug)}
                onClose={close}
                style={pct(p)}
                cardClass={placement(p)}
                pinRefs={pinRefs}
                label={`${d.number}. ${d.name} — ${meta.typeLabel}`}
                pin={
                  <span
                    className={cn(
                      "flex size-8 items-center justify-center rounded-full border-2 border-[#fffdf8] text-xs font-bold text-white shadow-md transition-transform duration-300 dark:border-[#111714]",
                      hot && "scale-125",
                    )}
                    style={{ backgroundColor: meta.pin }}
                  >
                    {d.number}
                  </span>
                }
                card={
                  <>
                    <p className="text-xs font-semibold tracking-[0.14em] text-muted-foreground uppercase">
                      No. {String(d.number).padStart(2, "0")} · {d.category}
                    </p>
                    <p className="mt-1 font-display text-lg leading-tight">{d.name}</p>
                    {d.tagline && <p className="mt-1 text-xs text-muted-foreground">{d.tagline}</p>}
                    <p className={cn("mt-2.5 inline-flex rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ring-inset", meta.className)}>{meta.typeLabel}</p>
                    <p className="mt-2 text-xs text-muted-foreground tabular">
                      {[formatKm(d.distance_km), d.travel_time].filter(Boolean).join(" · ")}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Link href={`/explore/${d.slug}`} className="inline-flex items-center gap-1 rounded-full bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground">
                        Guide <ArrowUpRight className="size-3.5" aria-hidden />
                      </Link>
                      {d.map_url && (
                        <a href={d.map_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-semibold">
                          <MapIcon className="size-3.5" aria-hidden /> Google Maps
                        </a>
                      )}
                    </div>
                  </>
                }
              />
            );
          })}
        </div>

        {/* legend */}
        <ul className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-xs text-muted-foreground" aria-label="Map legend">
          {(Object.keys(ACCESS_GROUP_META) as AccessGroup[])
            .filter((g) => groupsPresent.has(g))
            .map((g) => (
              <li key={g} className="flex items-center gap-2">
                <span className="size-3 rounded-full ring-2 ring-[#fffdf8] dark:ring-[#111714]" style={{ backgroundColor: ACCESS_GROUP_META[g].pin }} aria-hidden />
                <span>
                  <b className="font-semibold text-foreground">{ACCESS_GROUP_META[g].label}</b> — {ACCESS_GROUP_META[g].legend}
                </span>
              </li>
            ))}
          {shop && (
            <li className="flex items-center gap-2">
              <span className="flex size-4 items-center justify-center rounded bg-ink text-sand dark:bg-sand dark:text-ink" aria-hidden>
                <Store className="size-2.5" />
              </span>
              <b className="font-semibold text-foreground">Our rental shop</b>
            </li>
          )}
        </ul>
      </div>

      {/* index */}
      <div>
        <p className="eyebrow">Map index</p>
        <ol className="mt-4 divide-y border-y">
          {destinations.map((d) => {
            const meta = accessMeta(d.access_type);
            const onMap = visible.some((v) => v.slug === d.slug);
            return (
              <li
                key={d.slug}
                onMouseEnter={() => setHighlight(d.slug)}
                onMouseLeave={() => setHighlight(null)}
                className="group/row"
              >
                <Link
                  href={`/explore/${d.slug}`}
                  onFocus={() => setHighlight(d.slug)}
                  onBlur={() => setHighlight(null)}
                  className="flex items-center gap-4 py-3.5 transition-colors hover:text-primary"
                >
                  <span
                    className={cn("flex size-7 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-white", !onMap && "opacity-45")}
                    style={{ backgroundColor: meta.pin }}
                    aria-hidden
                  >
                    {d.number}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-display text-lg leading-tight">{d.name}</span>
                    <span className="block text-xs text-muted-foreground">
                      {meta.short}
                      {!meta.scooter && " · not by scooter"}
                      {d.distance_km !== null && ` · ${formatKm(d.distance_km)}`}
                    </span>
                  </span>
                  <ArrowUpRight className="size-4 shrink-0 opacity-40 transition-opacity group-hover/row:opacity-100" aria-hidden />
                </Link>
              </li>
            );
          })}
        </ol>
        {hasTwoViews && (
          <p className="mt-4 text-xs text-muted-foreground">
            Faded numbers are on the other map view — switch between “Around Gokarna” and “Day trips inland”.
          </p>
        )}
      </div>
    </div>
  );
}

function PinShell({
  id,
  uid,
  active,
  onOpen,
  onClose,
  style,
  cardClass,
  pin,
  card,
  label,
  pinRefs,
}: {
  id: string;
  uid: string;
  active: boolean;
  onOpen: () => void;
  onClose: (focusSlug?: string) => void;
  style: React.CSSProperties;
  cardClass: string;
  pin: React.ReactNode;
  card: React.ReactNode;
  label: string;
  pinRefs: React.RefObject<Map<string, HTMLButtonElement | null>>;
}) {
  const cardId = `${uid}-card-${id}`;
  return (
    <div
      className={cn("absolute -translate-x-1/2 -translate-y-1/2 transition-[left,top] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]", active ? "z-30" : "z-20")}
      style={style}
      onMouseEnter={onOpen}
      onMouseLeave={() => onClose()}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) onClose();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          onClose(id);
        }
      }}
    >
      <button
        ref={(el) => {
          pinRefs.current.set(id, el);
        }}
        type="button"
        aria-label={label}
        aria-expanded={active}
        aria-controls={cardId}
        onFocus={onOpen}
        onClick={() => (active ? onClose() : onOpen())}
        className="block rounded-full focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/50"
      >
        {pin}
      </button>
      <div id={cardId} hidden={!active} className={cardClass}>
        {/* invisible bridge keeps hover alive between pin and card */}
        <div aria-hidden className="absolute inset-x-0 -top-3 -bottom-3" />
        <div className="relative rounded-2xl border bg-popover p-4 text-popover-foreground shadow-[0_20px_50px_-20px_rgba(0,0,0,0.45)]">{card}</div>
      </div>
    </div>
  );
}
