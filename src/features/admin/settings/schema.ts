import { z } from "zod";

const text = (max: number) => z.string().trim().max(max);
const url = z
  .string()
  .trim()
  .max(1000)
  .refine((v) => v === "" || v.startsWith("/") || /^https?:\/\//.test(v), "Enter a full https:// link");
const slot = z
  .string()
  .trim()
  .regex(/^([01]\d|2[0-3]):[0-5]\d-([01]\d|2[0-3]):[0-5]\d$/, "Use HH:MM-HH:MM, e.g. 08:00-10:00")
  .refine((v) => v.slice(0, 5) < v.slice(6), "The slot must end after it starts");
const money = z.number().min(0).max(1_000_000);

export const settingsSchema = z
  .object({
    // business profile
    business_name: z.string().trim().min(2, "Business name is required").max(80),
    tagline: text(160),
    phone: text(30),
    whatsapp_number: z
      .string()
      .trim()
      .transform((v) => v.replace(/[\s+()-]/g, ""))
      .refine((v) => v === "" || /^\d{11,15}$/.test(v), "Digits only, with country code — e.g. 919876543210")
      .refine((v) => !v.startsWith("91") || v.length === 12, "Indian numbers are 91 followed by 10 digits")
      .refine((v) => !v.startsWith("0"), "Start with the country code, not 0"),
    email: z.union([z.literal(""), z.email("Enter a valid email")]),
    shop_address: text(400),
    shop_map_url: url,
    shop_lat: z.number().min(-90).max(90).nullable(),
    shop_lng: z.number().min(-180).max(180).nullable(),
    opening_hours: text(200),
    upi_id: z
      .string()
      .trim()
      .max(80)
      .refine((v) => v === "" || /^[\w.-]{2,}@[a-zA-Z][\w.-]*$/.test(v), "Looks like an invalid UPI ID (e.g. gokarnaride@okicici)"),
    upi_payee_name: text(80),
    social_instagram: url,
    // billing
    billing_mode: z.enum(["rolling_24h", "calendar_day"]),
    grace_minutes: z.number().int().min(0).max(600),
    partial_day_mode: z.enum(["full_day", "hourly", "half_day"]),
    half_day_max_hours: z.number().int().min(1).max(23),
    calendar_day_cutoff: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:MM"),
    min_rental_hours: z.number().int().min(1).max(720),
    max_rental_days: z.number().int().min(1).max(365),
    min_lead_minutes: z.number().int().min(0).max(10_080),
    turnaround_minutes: z.number().int().min(0).max(1440),
    late_fee_per_hour: money,
    late_fee_cap_per_day: money.nullable(),
    // quotation & holds
    quotation_validity_hours: z.number().int().min(1).max(720),
    hold_expiry_hours: z.number().int().min(1).max(168),
    hold_expiry_action: z.enum(["expire", "revert_to_pending"]),
    auto_confirm_on_payment: z.boolean(),
    // payments
    advance_percent: z.number().min(0).max(100),
    advance_min_amount: money,
    balance_policy: text(600),
    // delivery
    delivery_enabled: z.boolean(),
    delivery_max_radius_km: z.number().min(0).max(500).nullable(),
    delivery_min_hours: z.number().int().min(0).max(720),
    delivery_slots: z.array(slot).max(24),
    collection_slots: z.array(slot).max(24),
    // content
    pickup_instructions: text(3000),
    return_instructions: text(3000),
    cancellation_policy: text(6000),
    rental_terms: text(12000),
    required_documents: text(3000),
    about_story: text(8000),
    hero_image_url: url,
    hero_video_url: url,
  })
  .refine((v) => (v.shop_lat == null) === (v.shop_lng == null), { message: "Enter both latitude and longitude, or neither", path: ["shop_lng"] })
  .refine((v) => v.late_fee_cap_per_day == null || v.late_fee_cap_per_day >= v.late_fee_per_hour, {
    message: "The daily cap should be at least the hourly late fee",
    path: ["late_fee_cap_per_day"],
  });

export type SettingsInput = z.input<typeof settingsSchema>;
