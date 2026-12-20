"use server";

import { z } from "zod";
import { runAction, type ActionResult } from "@/lib/action";
import { rateLimit } from "@/lib/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";
import { zonedDateTime } from "@/lib/time";

const periodSchema = z
  .object({
    pickupDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a pickup date"),
    pickupTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Choose a pickup time"),
    returnDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a return date"),
    returnTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Choose a return time"),
  })
  .refine((v) => `${v.returnDate}T${v.returnTime}` > `${v.pickupDate}T${v.pickupTime}`, {
    path: ["returnDate"],
    error: "Return must be after pickup",
  });

export type PeriodAvailability = Record<string, { total: number; available: number }>;

/** Free units per vehicle for a period (counts only — no unit details are exposed). */
export async function getPeriodAvailability(raw: unknown): Promise<ActionResult<PeriodAvailability>> {
  return runAction(async () => {
    const limit = await rateLimit("fleet-availability", 40, 60_000);
    if (!limit.ok) throw new Error(`Too many requests — please wait ${limit.retryAfter}s.`);
    const input = periodSchema.parse(raw);
    const start = zonedDateTime(input.pickupDate, input.pickupTime);
    const end = zonedDateTime(input.returnDate, input.returnTime);
    if (end.getTime() - start.getTime() > 120 * 86_400_000) throw new Error("Please choose a shorter period.");
    const { data, error } = await createAdminClient().rpc("vehicle_availability_summary", {
      p_start: start.toISOString(),
      p_end: end.toISOString(),
    });
    if (error) throw new Error(error.message);
    const out: PeriodAvailability = {};
    for (const r of (data ?? []) as { vehicle_id: string; total_units: number; available_units: number }[]) {
      out[r.vehicle_id] = { total: Number(r.total_units), available: Number(r.available_units) };
    }
    return out;
  });
}
