// State model for the public booking wizard. The client only sends choices —
// never amounts; every price comes back from the getQuote server action.
import type { BookingRequestInput, QuoteInput } from "@/features/booking/schemas";
import type { DeliveryZone, RentalExtra } from "@/types/db";

export interface DetailsDraft {
  hotelName: string;
  address: string;
  mapsLink: string;
  contactPhone: string;
  instructions: string;
  slot: string;
}

export type ReturnChoice = "same" | "shop" | "collection";

export interface WizardState {
  pickupDate: string;
  pickupTime: string;
  returnDate: string;
  returnTime: string;
  pickupMode: "shop" | "delivery";
  pickupZoneId: string;
  delivery: DetailsDraft;
  returnChoice: ReturnChoice;
  collectionSameAsDelivery: boolean;
  returnZoneId: string;
  collection: DetailsDraft;
  extras: Record<string, number>;
  couponInput: string;
  couponCode: string | null;
  fullName: string;
  phone: string;
  email: string;
  riders: number;
  specialInstructions: string;
  acceptTerms: boolean;
  website: string;
}

export interface WizardVehicle {
  id: string;
  slug: string;
  name: string;
  brand: string;
  image: string | null;
  imageAlt: string;
  seats: number;
  helmets: number;
}

export interface WizardSettings {
  businessName: string;
  shopAddress: string;
  shopMapUrl: string;
  openingHours: string;
  deliveryEnabled: boolean;
  deliveryMinHours: number;
  deliverySlots: string[];
  collectionSlots: string[];
  pickupInstructions: string;
  requiredDocuments: string;
  cancellationPolicy: string;
}

export interface WizardData {
  vehicle: WizardVehicle;
  settings: WizardSettings;
  zones: DeliveryZone[];
  extras: RentalExtra[];
  today: string;
}

/** sessionStorage key prefix for the WhatsApp link handed to /book/requested. */
export const WA_STORAGE_PREFIX = "gk:wa:";

export const emptyDetails = (): DetailsDraft => ({ hotelName: "", address: "", mapsLink: "", contactPhone: "", instructions: "", slot: "" });

export const STEPS = [
  { key: "dates", title: "Dates & times", short: "Dates" },
  { key: "pickup", title: "Pickup & return", short: "Pickup" },
  { key: "extras", title: "Extras & promo", short: "Extras" },
  { key: "details", title: "Your details", short: "Details" },
  { key: "review", title: "Review & send", short: "Review" },
] as const;

export function returnMode(s: WizardState): "shop" | "delivery" {
  if (s.returnChoice === "same") return s.pickupMode;
  return s.returnChoice === "shop" ? "shop" : "delivery";
}

/** Collection reuses the delivery address/zone. */
export function collectionReusesDelivery(s: WizardState): boolean {
  if (returnMode(s) !== "delivery" || s.pickupMode !== "delivery") return false;
  return s.returnChoice === "same" || s.collectionSameAsDelivery;
}

export function effectiveReturnZone(s: WizardState): string | null {
  if (returnMode(s) !== "delivery") return null;
  return collectionReusesDelivery(s) ? s.pickupZoneId || null : s.returnZoneId || null;
}

export function quoteInput(s: WizardState, vehicleId: string): QuoteInput {
  return {
    vehicleId,
    pickupDate: s.pickupDate,
    pickupTime: s.pickupTime,
    returnDate: s.returnDate,
    returnTime: s.returnTime,
    pickupMode: s.pickupMode,
    returnMode: returnMode(s),
    pickupZoneId: s.pickupMode === "delivery" ? s.pickupZoneId || null : null,
    returnZoneId: effectiveReturnZone(s),
    extras: Object.entries(s.extras)
      .filter(([, q]) => q > 0)
      .map(([extraId, quantity]) => ({ extraId, quantity })),
    couponCode: s.couponCode || null,
  };
}

export function submission(s: WizardState, vehicleId: string): BookingRequestInput {
  const rMode = returnMode(s);
  const reuse = collectionReusesDelivery(s);
  return {
    ...quoteInput(s, vehicleId),
    fullName: s.fullName,
    phone: s.phone,
    email: s.email,
    riders: s.riders,
    specialInstructions: s.specialInstructions,
    delivery: s.pickupMode === "delivery" ? s.delivery : null,
    collectionSameAsDelivery: reuse,
    collection: rMode === "delivery" && !reuse ? s.collection : null,
    acceptTerms: s.acceptTerms as true,
    website: s.website,
  };
}

export type Errors = Record<string, string>;

const digits = (v: string) => v.replace(/\D/g, "");

function validateDetails(d: DetailsDraft, prefix: string, errors: Errors) {
  if (d.hotelName.trim().length < 2) errors[`${prefix}.hotelName`] = "Enter the hotel or stay name";
  if (d.address.trim().length < 8) errors[`${prefix}.address`] = "Enter the full address";
  if (d.mapsLink.trim() && !/^https?:\/\//i.test(d.mapsLink.trim())) errors[`${prefix}.mapsLink`] = "Paste a full link starting with https://";
  if (digits(d.contactPhone).length < 10) errors[`${prefix}.contactPhone`] = "Enter a contact number";
}

/** Client-side checks per step (the server validates everything again). */
export function validateStep(step: number, s: WizardState, today: string): Errors {
  const e: Errors = {};
  if (step === 0) {
    if (!s.pickupDate) e.pickupDate = "Choose a pickup date";
    else if (s.pickupDate < today) e.pickupDate = "Pickup can't be in the past";
    if (!s.returnDate) e.returnDate = "Choose a return date";
    else if (`${s.returnDate}T${s.returnTime}` <= `${s.pickupDate}T${s.pickupTime}`) e.returnDate = "Return must be after pickup";
  }
  if (step === 1) {
    if (s.pickupMode === "delivery") {
      if (!s.pickupZoneId) e.pickupZoneId = "Choose your delivery area";
      validateDetails(s.delivery, "delivery", e);
    }
    if (returnMode(s) === "delivery" && !collectionReusesDelivery(s)) {
      if (!s.returnZoneId) e.returnZoneId = "Choose the collection area";
      validateDetails(s.collection, "collection", e);
    }
  }
  if (step === 3) {
    if (s.fullName.trim().length < 2) e.fullName = "Enter your full name";
    if (digits(s.phone).length < 10) e.phone = "Enter a valid mobile number";
    if (s.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.email.trim())) e.email = "Enter a valid email";
    if (!s.acceptTerms) e.acceptTerms = "Please accept the rental terms";
  }
  return e;
}

/** Which step a (server) field error belongs to. */
export function stepOfField(key: string): number {
  if (/^(pickupDate|pickupTime|returnDate|returnTime|vehicleId)/.test(key)) return 0;
  if (/^(pickupMode|returnMode|pickupZoneId|returnZoneId|delivery|collection)/.test(key)) return 1;
  if (/^(extras|couponCode)/.test(key)) return 2;
  if (/^(fullName|phone|email|riders|specialInstructions|acceptTerms|website)/.test(key)) return 3;
  return 4;
}
