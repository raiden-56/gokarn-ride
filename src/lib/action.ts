import { ZodError } from "zod";
import { AuthError } from "@/lib/auth";

export type ActionResult<T = undefined> =
  | { ok: true; data: T; message?: string }
  | { ok: false; error: string; fieldErrors?: Record<string, string> };

const DB_ERRORS: Record<string, string> = {
  VEHICLE_UNAVAILABLE: "This vehicle is already held or booked for an overlapping period.",
  ADVANCE_NOT_PAID: "The required advance has not been verified yet.",
  INVALID_TRANSITION: "This action is not allowed in the booking's current status.",
  REASON_REQUIRED: "Please give a reason.",
  QUOTE_LOCKED: "Confirmed bookings keep their original quotation.",
  RELEASE_HOLD_FIRST: "Release the vehicle hold before changing dates or vehicle.",
  BALANCE_OUTSTANDING: "There is still an outstanding balance on this booking.",
  DEPOSIT_UNSETTLED: "Record the deposit refund before completing the booking.",
  HANDOVER_CHECKS_INCOMPLETE: "ID, driving licence and rental agreement must all be verified before handover.",
  DUPLICATE_TRANSACTION: "This transaction reference has already been recorded.",
  TRANSACTION_REF_REQUIRED: "UPI payments need the UTR / transaction reference.",
  CONFLICTS_WITH_BOOKING: "The vehicle is held, reserved or rented during this period.",
  CUSTOMER_BLOCKED: "We are unable to accept a booking for this phone number. Please contact us.",
  INVALID_PHONE: "Please enter a valid mobile number.",
  UNIT_INVALID: "Choose an active unit of the requested vehicle.",
  UNIT_NOT_ASSIGNED: "Assign a vehicle unit first.",
  ALREADY_PROCESSED: "This payment has already been processed.",
  LAST_SUPER_ADMIN: "At least one active super admin is required.",
  NO_ACTIVE_HOLD: "There is no active hold on this booking.",
  FORBIDDEN: "You do not have permission to do this.",
  INVALID_AMOUNT: "Please check the amount.",
};

/** Turns a Postgres/PostgREST error message into a friendly sentence. */
export function friendlyDbError(message: string | undefined | null): string {
  if (!message) return "Something went wrong. Please try again.";
  const code = message.split(":")[0].trim();
  if (DB_ERRORS[code]) {
    const detail = message.includes(":") ? message.slice(message.indexOf(":") + 1).trim() : "";
    return code === "INVALID_TRANSITION" || code === "BALANCE_OUTSTANDING" ? `${DB_ERRORS[code]} ${detail}`.trim() : DB_ERRORS[code];
  }
  if (message.includes("violates row-level security") || message.includes("permission denied")) return DB_ERRORS.FORBIDDEN;
  if (message.includes("duplicate key")) return "This record already exists.";
  return message.length < 160 ? message : "Something went wrong. Please try again.";
}

/** Wraps a server action body: maps auth, validation and DB errors to ActionResult. */
export async function runAction<T>(fn: () => Promise<T>, successMessage?: string): Promise<ActionResult<T>> {
  try {
    const data = await fn();
    return { ok: true, data, message: successMessage };
  } catch (err) {
    if (err instanceof AuthError) return { ok: false, error: err.message };
    if (err instanceof ZodError) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of err.issues) fieldErrors[issue.path.join(".")] ??= issue.message;
      return { ok: false, error: err.issues[0]?.message ?? "Please check the form.", fieldErrors };
    }
    if (err && typeof err === "object" && "digest" in err && String((err as { digest: unknown }).digest).startsWith("NEXT_")) {
      throw err; // let redirect()/notFound() propagate
    }
    const message = err instanceof Error ? err.message : String(err);
    console.error("[action]", message);
    return { ok: false, error: friendlyDbError(message) };
  }
}

/** Throws a PostgREST error so runAction can translate it. */
export function check<T>(result: { data: T; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message);
  return result.data;
}
