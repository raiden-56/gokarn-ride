import { z } from "zod";

const dateKey = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date");
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Choose a time");
const optionalUuid = z.union([z.uuid(), z.literal(""), z.null()]).optional().transform((v) => v || null);

export const quoteInputSchema = z.object({
  vehicleId: z.uuid(),
  pickupDate: dateKey,
  pickupTime: time,
  returnDate: dateKey,
  returnTime: time,
  pickupMode: z.enum(["shop", "delivery"]).default("shop"),
  returnMode: z.enum(["shop", "delivery"]).default("shop"),
  pickupZoneId: optionalUuid,
  returnZoneId: optionalUuid,
  extras: z.array(z.object({ extraId: z.uuid(), quantity: z.number().int().min(0).max(5) })).max(10).default([]),
  couponCode: z.string().trim().max(32).optional().nullable(),
});
export type QuoteInput = z.input<typeof quoteInputSchema>;

const deliveryDetailsSchema = z.object({
  hotelName: z.string().trim().min(2, "Enter the hotel or stay name").max(120),
  address: z.string().trim().min(8, "Enter the full address").max(400),
  mapsLink: z
    .string()
    .trim()
    .max(500)
    .refine((v) => v === "" || /^https?:\/\//i.test(v), "Paste a full link starting with https://")
    .default(""),
  contactPhone: z.string().trim().min(10, "Enter a contact number").max(20),
  instructions: z.string().trim().max(500).default(""),
  slot: z.string().trim().max(40).default(""),
});

export const bookingRequestSchema = quoteInputSchema
  .extend({
    fullName: z.string().trim().min(2, "Enter your full name").max(100),
    phone: z.string().trim().min(10, "Enter a valid mobile number").max(20),
    email: z.union([z.email("Enter a valid email"), z.literal("")]).optional().default(""),
    riders: z.coerce.number().int().min(1).max(2).default(1),
    specialInstructions: z.string().trim().max(1000).default(""),
    delivery: deliveryDetailsSchema.optional().nullable(),
    collectionSameAsDelivery: z.boolean().default(true),
    collection: deliveryDetailsSchema.optional().nullable(),
    acceptTerms: z.literal(true, { error: "Please accept the rental terms" }),
    website: z.string().max(0).optional().default(""), // honeypot
  })
  .superRefine((v, ctx) => {
    if (v.pickupMode === "delivery" && !v.delivery) ctx.addIssue({ code: "custom", path: ["delivery"], message: "Enter delivery details" });
    if (v.returnMode === "delivery" && !v.collectionSameAsDelivery && !v.collection) {
      ctx.addIssue({ code: "custom", path: ["collection"], message: "Enter collection details" });
    }
    if (v.returnMode === "delivery" && v.collectionSameAsDelivery && !v.delivery) {
      ctx.addIssue({ code: "custom", path: ["collection"], message: "Enter collection details" });
    }
  });
export type BookingRequestInput = z.input<typeof bookingRequestSchema>;

export const lookupSchema = z.object({
  reference: z.string().trim().toUpperCase().regex(/^GK\d{4}-[A-Z0-9]{5}$/, "Booking references look like GK2612-AB3CD"),
  phone: z.string().trim().min(10, "Enter the mobile number used for the booking").max(20),
});

export const enquirySchema = z.object({
  type: z.enum(["general", "availability", "cancellation", "extension", "delivery", "feedback"]).default("general"),
  name: z.string().trim().min(2, "Enter your name").max(100),
  phone: z.string().trim().min(10, "Enter a valid mobile number").max(20),
  email: z.union([z.email(), z.literal("")]).optional().default(""),
  subject: z.string().trim().max(150).default(""),
  message: z.string().trim().min(5, "Tell us a little more").max(2000),
  reference: z.string().trim().max(20).optional().default(""),
  website: z.string().max(0).optional().default(""),
});

export const reviewSubmissionSchema = z.object({
  reference: z.string().trim().toUpperCase(),
  phone: z.string().trim().min(10).max(20),
  rating: z.coerce.number().int().min(1).max(5),
  title: z.string().trim().max(120).default(""),
  body: z.string().trim().min(10, "Please write at least a sentence").max(1500),
  location: z.string().trim().max(80).default(""),
});
