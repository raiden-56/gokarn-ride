import type { AccessType, BookingStatus, DeliveryStatus, DepositStatus, PaymentStatus, UnitStatus, VerificationStatus } from "@/types/db";

export type Tone = "neutral" | "info" | "warning" | "success" | "danger" | "brand" | "gold";

export const BOOKING_STATUS: Record<BookingStatus, { label: string; tone: Tone; customer: string }> = {
  new_request: { label: "New request", tone: "info", customer: "Request received — awaiting review" },
  pending_confirmation: { label: "Pending confirmation", tone: "info", customer: "Being reviewed by our team" },
  quotation_sent: { label: "Quotation sent", tone: "gold", customer: "Quotation sent — please review" },
  awaiting_payment: { label: "Awaiting payment", tone: "warning", customer: "Approved — advance payment due" },
  confirmed: { label: "Confirmed", tone: "success", customer: "Confirmed" },
  handed_over: { label: "Vehicle handed over", tone: "brand", customer: "Vehicle handed over" },
  active: { label: "Active rental", tone: "brand", customer: "Ride in progress" },
  returned: { label: "Returned", tone: "gold", customer: "Vehicle returned — settling up" },
  completed: { label: "Completed", tone: "neutral", customer: "Completed" },
  cancelled: { label: "Cancelled", tone: "danger", customer: "Cancelled" },
  rejected: { label: "Rejected", tone: "danger", customer: "Not available — request declined" },
  no_show: { label: "No-show", tone: "danger", customer: "Marked as no-show" },
  expired: { label: "Hold expired", tone: "danger", customer: "Hold expired — payment not received in time" },
};

export const PAYMENT_STATUS: Record<PaymentStatus, { label: string; tone: Tone }> = {
  unpaid: { label: "Unpaid", tone: "neutral" },
  advance_partial: { label: "Advance partially paid", tone: "warning" },
  advance_paid: { label: "Advance paid", tone: "info" },
  fully_paid: { label: "Fully paid", tone: "success" },
  refund_pending: { label: "Refund pending", tone: "warning" },
  partially_refunded: { label: "Partially refunded", tone: "gold" },
  refunded: { label: "Refunded", tone: "neutral" },
};

export const DELIVERY_STATUS: Record<DeliveryStatus, { label: string; tone: Tone }> = {
  not_assigned: { label: "Not assigned", tone: "neutral" },
  assigned: { label: "Assigned", tone: "info" },
  out_for_delivery: { label: "Out for delivery", tone: "warning" },
  delivered: { label: "Delivered", tone: "success" },
  collection_scheduled: { label: "Collection scheduled", tone: "info" },
  collected: { label: "Collected", tone: "success" },
  completed: { label: "Completed", tone: "neutral" },
};

export const DEPOSIT_STATUS: Record<DepositStatus, { label: string; tone: Tone }> = {
  pending: { label: "Not collected", tone: "neutral" },
  collected: { label: "Collected", tone: "info" },
  refund_pending: { label: "Refund pending", tone: "warning" },
  partially_refunded: { label: "Partially refunded", tone: "gold" },
  refunded: { label: "Refunded", tone: "success" },
  forfeited: { label: "Forfeited", tone: "danger" },
};

export const UNIT_STATUS: Record<UnitStatus, { label: string; tone: Tone }> = {
  available: { label: "Available", tone: "success" },
  held: { label: "Temporarily held", tone: "warning" },
  reserved: { label: "Reserved", tone: "info" },
  rented: { label: "Rented", tone: "brand" },
  maintenance: { label: "Under maintenance", tone: "danger" },
  inactive: { label: "Inactive", tone: "neutral" },
};

export const VERIFICATION_STATUS: Record<VerificationStatus, { label: string; tone: Tone }> = {
  pending: { label: "Pending", tone: "warning" },
  verified: { label: "Verified", tone: "success" },
  rejected: { label: "Rejected", tone: "danger" },
};

export const ACCESS_TYPE: Record<AccessType, { label: string; short: string; scooter: boolean }> = {
  road: { label: "Road access — ride right up", short: "Road", scooter: true },
  trek: { label: "Trek only", short: "Trek", scooter: false },
  boat: { label: "Boat only", short: "Boat", scooter: false },
  road_and_trek: { label: "Ride to the trailhead, then walk", short: "Road + walk", scooter: true },
  road_and_boat: { label: "Ride, then boat", short: "Road + boat", scooter: true },
  trek_or_boat: { label: "No road — trek or boat only", short: "Trek / boat", scooter: false },
};

/** Statuses in which a booking occupies (or will occupy) a vehicle. */
export const LIVE_BOOKING_STATUSES: BookingStatus[] = ["awaiting_payment", "confirmed", "handed_over", "active"];
export const PENDING_REQUEST_STATUSES: BookingStatus[] = ["new_request", "pending_confirmation", "quotation_sent"];
export const TERMINAL_STATUSES: BookingStatus[] = ["completed", "cancelled", "rejected", "no_show", "expired"];

export const TONE_CLASSES: Record<Tone, string> = {
  neutral: "bg-muted text-muted-foreground ring-border",
  info: "bg-sky-50 text-sky-800 ring-sky-200 dark:bg-sky-950/40 dark:text-sky-200 dark:ring-sky-900",
  warning: "bg-amber-50 text-amber-800 ring-amber-200 dark:bg-amber-950/40 dark:text-amber-200 dark:ring-amber-900",
  success: "bg-emerald-50 text-emerald-800 ring-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-200 dark:ring-emerald-900",
  danger: "bg-red-50 text-red-700 ring-red-200 dark:bg-red-950/40 dark:text-red-200 dark:ring-red-900",
  brand: "bg-primary/10 text-primary ring-primary/25",
  gold: "bg-gold/15 text-[#7a5523] ring-gold/40 dark:text-gold",
};
