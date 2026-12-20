import type { Tone } from "@/lib/status";
import type { EnquiryStatus, EnquiryType } from "@/types/db";

export const ENQUIRY_STATUS: Record<EnquiryStatus, { label: string; tone: Tone }> = {
  new: { label: "New", tone: "info" },
  in_progress: { label: "In progress", tone: "warning" },
  resolved: { label: "Resolved", tone: "success" },
  closed: { label: "Closed", tone: "neutral" },
};

export const ENQUIRY_TYPE: Record<EnquiryType, string> = {
  general: "General",
  availability: "Availability",
  cancellation: "Cancellation",
  extension: "Extension",
  delivery: "Delivery",
  feedback: "Feedback",
};

