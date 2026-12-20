import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/env";
import { getDestinations, getRoutes, getVehicles } from "@/features/site/queries";

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  const pages: { path: string; priority: number; freq: "daily" | "weekly" | "monthly" | "yearly" }[] = [
    { path: "/", priority: 1, freq: "daily" },
    { path: "/scooters", priority: 0.95, freq: "daily" },
    { path: "/explore", priority: 0.8, freq: "weekly" },
    { path: "/how-it-works", priority: 0.7, freq: "monthly" },
    { path: "/compare", priority: 0.6, freq: "weekly" },
    { path: "/about", priority: 0.6, freq: "monthly" },
    { path: "/contact", priority: 0.7, freq: "monthly" },
    { path: "/faq", priority: 0.6, freq: "monthly" },
    { path: "/reviews", priority: 0.5, freq: "weekly" },
    { path: "/gallery", priority: 0.4, freq: "monthly" },
    { path: "/terms", priority: 0.3, freq: "yearly" },
    { path: "/credits", priority: 0.1, freq: "yearly" },
  ];

  const [vehicles, destinations, routes] = await Promise.all([
    getVehicles().catch(() => []),
    getDestinations().catch(() => []),
    getRoutes().catch(() => []),
  ]);

  return [
    ...pages.map((p) => ({ url: `${siteUrl}${p.path === "/" ? "" : p.path}`, lastModified: now, changeFrequency: p.freq, priority: p.priority })),
    ...vehicles.map((v) => ({ url: `${siteUrl}/scooters/${v.slug}`, lastModified: new Date(v.updated_at), changeFrequency: "daily" as const, priority: 0.85 })),
    ...destinations.map((d) => ({ url: `${siteUrl}/explore/${d.slug}`, lastModified: now, changeFrequency: "monthly" as const, priority: 0.6 })),
    ...routes.map((r) => ({ url: `${siteUrl}/explore/routes/${r.slug}`, lastModified: now, changeFrequency: "monthly" as const, priority: 0.5 })),
  ];
}
