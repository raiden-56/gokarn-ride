import type { BookingStatus } from "@/types/db";

/** A rental-pass token: 64 lowercase hex characters (two random UUIDs without dashes). */
export const PASS_TOKEN_RE = /^[a-f0-9]{64}$/;

/** Pulls the pass token out of whatever a QR code contained (full URL or bare path). */
export function tokenFromScan(raw: string): string | null {
  const m = raw.trim().match(/\/admin\/scan\/([a-f0-9]{64})(?:[/?#]|$)/);
  return m ? m[1] : null;
}

export type VerdictTone = "go" | "wait" | "stop" | "done";

export interface PassVerdict {
  tone: VerdictTone;
  title: string;
  detail: string;
  /** Where the primary button should take staff on the booking page. */
  action: { label: string; anchor: "handover" | "return" | "deposit" | "payments" } | null;
}

const HOUR = 3_600_000;

/**
 * What staff should do with a scanned pass. Always computed from the live booking,
 * never from anything printed on the pass.
 */
export function passVerdict(status: BookingStatus, pickupAt: string, now: number): PassVerdict {
  switch (status) {
    case "confirmed": {
      const hoursAway = (new Date(pickupAt).getTime() - now) / HOUR;
      if (hoursAway > 24) {
        return {
          tone: "wait",
          title: "Valid pass, but pickup is later",
          detail: "Payment is verified. The booked pickup time hasn't come yet — check the date before handing over.",
          action: { label: "Start handover anyway", anchor: "handover" },
        };
      }
      return {
        tone: "go",
        title: "Valid pass — ready for handover",
        detail: "Payment is verified. Check the licence and photo ID match the name, collect any balance and deposit, then hand over.",
        action: { label: "Start handover", anchor: "handover" },
      };
    }
    case "handed_over":
    case "active":
      return {
        tone: "wait",
        title: "Already handed over",
        detail: "This scooter is out on rent. If the customer is returning it, do the return inspection.",
        action: { label: "Start return inspection", anchor: "return" },
      };
    case "returned":
      return {
        tone: "done",
        title: "Returned — settle the deposit",
        detail: "The return is recorded. Refund or deduct the deposit to close the booking.",
        action: { label: "Settle deposit", anchor: "deposit" },
      };
    case "completed":
      return { tone: "done", title: "Rental completed", detail: "Nothing left to do for this booking.", action: null };
    case "awaiting_payment":
      return {
        tone: "stop",
        title: "Not confirmed — payment not verified",
        detail: "Do not hand over. Verify the advance payment first; the booking confirms automatically once it is verified.",
        action: { label: "Go to payments", anchor: "payments" },
      };
    case "new_request":
    case "pending_confirmation":
    case "quotation_sent":
      return {
        tone: "stop",
        title: "Not approved yet",
        detail: "Do not hand over. This is still a booking request — approve it and verify the advance first.",
        action: null,
      };
    case "cancelled":
    case "rejected":
    case "expired":
    case "no_show":
      return {
        tone: "stop",
        title: `Booking ${status === "no_show" ? "marked no-show" : status}`,
        detail: "Do not hand over. This pass is no longer valid.",
        action: null,
      };
  }
}
