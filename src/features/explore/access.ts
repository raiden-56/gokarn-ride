import { ACCESS_TYPE } from "@/lib/status";
import type { AccessType, RouteDuration } from "@/types/db";

/** Three visual families of access so road / ride-then-walk / no-road are never confused. */
export type AccessGroup = "road" | "mixed" | "no_road";

export const ACCESS_GROUP: Record<AccessType, AccessGroup> = {
  road: "road",
  road_and_trek: "mixed",
  road_and_boat: "mixed",
  trek: "no_road",
  boat: "no_road",
  trek_or_boat: "no_road",
};

export const ACCESS_GROUP_META: Record<AccessGroup, { label: string; legend: string; pin: string; className: string }> = {
  road: {
    label: "Ride all the way",
    legend: "Scooter-friendly road right up to it",
    pin: "#176B59",
    className: "bg-primary/10 text-primary ring-primary/25",
  },
  mixed: {
    label: "Ride, then walk or boat",
    legend: "Park your scooter, then a short walk or boat",
    pin: "#B9844A",
    className: "bg-gold/15 text-[#7a5523] ring-gold/40 dark:text-gold",
  },
  no_road: {
    label: "No road — trek or boat",
    legend: "Not reachable by scooter. Park nearby and trek or take a boat",
    pin: "#E87545",
    className: "bg-coral/10 text-[#a8471d] ring-coral/30 dark:text-coral",
  },
};

export function accessMeta(type: AccessType) {
  const base = ACCESS_TYPE[type];
  const group = ACCESS_GROUP[type];
  return { ...base, group, ...ACCESS_GROUP_META[group], typeLabel: base.label };
}

/** Plain-language verdict for the "Getting there" block. */
export function gettingThereVerdict(type: AccessType, name: string): { title: string; body: string } {
  switch (type) {
    case "road":
      return { title: "You can ride all the way", body: `${name} is on a road your scooter can use, right up to the parking area.` };
    case "road_and_trek":
      return { title: "Ride, then walk the last stretch", body: `Ride to the nearest parking point, leave the scooter there, and walk the final part to ${name}.` };
    case "road_and_boat":
      return { title: "Ride, then take a boat", body: `Ride to the jetty or beach parking, then continue to ${name} by boat when the sea allows.` };
    case "trek":
      return { title: "Trek only — not reachable by scooter", body: `There is no road to ${name}. Park your scooter at the nearest road point and continue on foot.` };
    case "boat":
      return { title: "Boat only — not reachable by scooter", body: `There is no road to ${name}. Park your scooter and continue by boat when boats are operating.` };
    case "trek_or_boat":
      return { title: "Not reachable by scooter — trek or boat only", body: `There is no road to ${name}. Ride to the nearest beach parking, leave the scooter there, then trek or take a boat.` };
  }
}

export const ROUTE_DURATION: Record<RouteDuration, { label: string; short: string }> = {
  half_day: { label: "Half-day ride", short: "Half day" },
  one_day: { label: "One-day itinerary", short: "One day" },
  two_day: { label: "Two-day itinerary", short: "Two days" },
};

export function formatKm(km: number | null | undefined) {
  if (km === null || km === undefined) return null;
  const n = Number(km);
  return `${n % 1 === 0 ? n.toFixed(0) : n.toFixed(1)} km`;
}

/** Splits admin-entered long text into paragraphs. */
export function toParagraphs(text: string | null | undefined): string[] {
  return (text ?? "")
    .split(/\n\s*\n|\r\n\s*\r\n/)
    .map((p) => p.trim())
    .filter(Boolean);
}
