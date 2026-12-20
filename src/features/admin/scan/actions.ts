"use server";

import { z } from "zod";
import { assertRole } from "@/lib/auth";
import { runAction, type ActionResult } from "@/lib/action";
import { createClient } from "@/lib/supabase/server";

const schema = z.object({
  reference: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9-]{4,20}$/, "Enter the booking reference, e.g. GK2612-AB3CD"),
});

/** Manual fallback when a QR can't be scanned: find the pass by booking reference. */
export async function findPassByReference(raw: unknown): Promise<ActionResult<{ href: string }>> {
  return runAction(async () => {
    await assertRole("staff");
    const { reference } = schema.parse(raw);
    const supabase = await createClient();
    const { data } = await supabase.from("bookings").select("pass_token").eq("reference", reference).maybeSingle();
    if (!data?.pass_token) throw new Error(`No booking found with reference ${reference}.`);
    return { href: `/admin/scan/${data.pass_token as string}` };
  });
}
