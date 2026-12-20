import { z } from "zod";

export const ACCESS_TYPES = ["road", "trek", "boat", "road_and_trek", "road_and_boat", "trek_or_boat"] as const;
export const NO_SCOOTER_ACCESS: readonly string[] = ["trek", "boat", "trek_or_boat"];

/** Plain-language explanation of each access type, shown to admins. */
export const ACCESS_EXPLANATION: Record<(typeof ACCESS_TYPES)[number], string> = {
  road: "A scooter can be ridden right up to the place (parking nearby).",
  trek: "Only reachable on foot. Riders park elsewhere and walk the trail.",
  boat: "Only reachable by boat. Riders park at the jetty or beach and take a boat.",
  road_and_trek: "Ride to the trailhead or parking spot, then walk the last part.",
  road_and_boat: "Ride to the jetty, then continue by boat.",
  trek_or_boat: "There is no road. Visitors either trek or take a boat. Never call this place scooter-accessible.",
};

export const slugSchema = z
  .string()
  .trim()
  .min(2, "Slug is required")
  .max(80)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use lowercase letters, numbers and hyphens only (e.g. om-beach)");

const text = (max = 2000) => z.string().trim().max(max).default("");
const optionalUrl = z
  .string()
  .trim()
  .max(1000)
  .refine((v) => v === "" || v.startsWith("/") || /^https?:\/\//.test(v), "Enter a full https:// link or a /images/… path")
  .default("");
const list = z.array(z.string().trim().max(300)).max(40).transform((v) => v.filter(Boolean));

export const destinationSchema = z
  .object({
    id: z.uuid(),
    slug: slugSchema,
    name: z.string().trim().min(2, "Name is required").max(120),
    category: z.string().trim().min(2, "Category is required").max(40),
    tagline: text(200),
    summary: text(600),
    description: text(6000),
    hero_image_url: optionalUrl,
    hero_image_credit: text(300),
    distance_km: z.number().min(0).max(1000).nullable(),
    travel_time: text(60),
    best_time: text(200),
    access_type: z.enum(ACCESS_TYPES),
    scooter_accessible: z.boolean(),
    access_notes: text(1500),
    safety_notes: text(1500),
    parking_info: text(600),
    entry_fee: text(200),
    map_url: optionalUrl,
    lat: z.number().min(-90).max(90).nullable(),
    lng: z.number().min(-180).max(180).nullable(),
    nearby: list,
    highlights: list,
    is_published: z.boolean(),
  })
  .refine((d) => !(d.scooter_accessible && NO_SCOOTER_ACCESS.includes(d.access_type)), {
    message: "This place has no road access, so it cannot be marked scooter accessible.",
    path: ["scooter_accessible"],
  });
export type DestinationInput = z.input<typeof destinationSchema>;

export const routeStopSchema = z.object({
  destination_slug: z.string().trim().max(80).default(""),
  time: z.string().trim().max(40).default(""),
  title: z.string().trim().min(1, "Every stop needs a title").max(120),
  note: z.string().trim().max(1000).default(""),
  access: z.enum(ACCESS_TYPES),
});

export const routeSchema = z.object({
  id: z.uuid(),
  slug: slugSchema,
  title: z.string().trim().min(2, "Title is required").max(140),
  duration: z.enum(["half_day", "one_day", "two_day"]),
  summary: text(1500),
  hero_image_url: optionalUrl,
  stops: z.array(routeStopSchema).min(1, "Add at least one stop").max(30),
  total_distance_km: z.number().min(0).max(2000).nullable(),
  tips: list,
  is_published: z.boolean(),
});
export type RouteInput = z.input<typeof routeSchema>;

export const ROUTE_DURATION_LABEL = { half_day: "Half day", one_day: "One day", two_day: "Two days" } as const;

export const REVIEW_SOURCES = ["website", "google", "whatsapp", "in_person", "other"] as const;
export const REVIEW_SOURCE_LABEL: Record<(typeof REVIEW_SOURCES)[number], string> = {
  website: "Website",
  google: "Google",
  whatsapp: "WhatsApp",
  in_person: "In person",
  other: "Other",
};

export const TRUST_ICONS = ["wrench", "receipt", "mouse-pointer-click", "hard-hat", "map-pin", "compass", "life-buoy", "shield-check"] as const;
export type TrustIcon = (typeof TRUST_ICONS)[number];

export const GALLERY_CATEGORIES = ["gokarna", "fleet", "riders"] as const;
export const FAQ_CATEGORIES = ["general", "documents", "rental", "payments", "delivery", "support"] as const;
