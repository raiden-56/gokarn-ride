"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { assertRole } from "@/lib/auth";
import { check, runAction, type ActionResult } from "@/lib/action";
import { createClient } from "@/lib/supabase/server";
import { zonedDateTime } from "@/lib/time";

const uuid = z.uuid();
const optDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .nullable();

const couponSchema = z
  .object({
    id: uuid.optional(),
    code: z
      .string()
      .trim()
      .toUpperCase()
      .min(3, "Use at least 3 characters")
      .max(24)
      .regex(/^[A-Z0-9_-]+$/, "Use letters, numbers, dashes or underscores"),
    description: z.string().trim().max(200),
    discount_type: z.enum(["percent", "flat"]),
    value: z.number().positive("Enter a discount above 0").max(100_000),
    max_discount: z.number().positive().max(100_000).nullable(),
    min_amount: z.number().min(0).max(1_000_000).nullable(),
    min_days: z.number().int().min(1).max(365).nullable(),
    valid_from: optDate,
    valid_to: optDate,
    usage_limit: z.number().int().min(1).max(1_000_000).nullable(),
    vehicle_ids: z.array(uuid).max(100),
    is_active: z.boolean(),
  })
  .superRefine((c, ctx) => {
    if (c.discount_type === "percent" && c.value > 100) ctx.addIssue({ code: "custom", message: "A percentage cannot exceed 100", path: ["value"] });
    if (c.valid_from && c.valid_to && c.valid_to < c.valid_from) ctx.addIssue({ code: "custom", message: "End date must be after the start date", path: ["valid_to"] });
  });

function refresh() {
  revalidatePath("/admin/coupons");
  revalidatePath("/", "layout");
}

export async function saveCoupon(raw: unknown): Promise<ActionResult<null>> {
  return runAction(async () => {
    const user = await assertRole("admin");
    const { id, valid_from, valid_to, vehicle_ids, ...c } = couponSchema.parse(raw);
    const row = {
      ...c,
      // Dates are whole days in IST: valid from 00:00 to 23:59 on the chosen days.
      valid_from: valid_from ? zonedDateTime(valid_from, "00:00").toISOString() : null,
      valid_to: valid_to ? zonedDateTime(valid_to, "23:59:59").toISOString() : null,
      vehicle_ids: vehicle_ids.length ? vehicle_ids : null,
      max_discount: c.discount_type === "percent" ? c.max_discount : null,
    };
    const supabase = await createClient();
    const dupe = await supabase.from("coupons").select("id").eq("code", row.code).maybeSingle();
    if (dupe.data && dupe.data.id !== id) throw new Error("A coupon with this code already exists.");
    if (id) check(await supabase.from("coupons").update(row).eq("id", id));
    else check(await supabase.from("coupons").insert({ ...row, created_by: user.id }));
    refresh();
    return null;
  }, "Coupon saved.");
}

export async function setCouponActive(id: string, active: boolean): Promise<ActionResult<null>> {
  return runAction(async () => {
    await assertRole("admin");
    const supabase = await createClient();
    check(await supabase.from("coupons").update({ is_active: z.boolean().parse(active) }).eq("id", uuid.parse(id)));
    refresh();
    return null;
  }, active ? "Coupon activated." : "Coupon paused.");
}

export async function deleteCoupon(id: string): Promise<ActionResult<null>> {
  return runAction(async () => {
    await assertRole("admin");
    const supabase = await createClient();
    const c = check(await supabase.from("coupons").select("used_count").eq("id", uuid.parse(id)).single()) as { used_count: number };
    if (c.used_count > 0) throw new Error("This coupon has been used on bookings. Pause it instead of deleting it.");
    check(await supabase.from("coupons").delete().eq("id", id));
    refresh();
    return null;
  }, "Coupon deleted.");
}
