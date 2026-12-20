"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { assertRole } from "@/lib/auth";
import { check, runAction, type ActionResult } from "@/lib/action";
import { createClient } from "@/lib/supabase/server";

const uuid = z.uuid();

function refresh() {
  revalidatePath("/admin/reviews");
  revalidatePath("/", "layout");
}

const imageUrl = z
  .string()
  .trim()
  .max(1000)
  .refine((v) => v === "" || v.startsWith("/") || /^https?:\/\//.test(v), "Enter a full https:// link")
  .transform((v) => v || null);

const editSchema = z.object({
  customer_name: z.string().trim().min(2, "Name is required").max(80),
  location: z.string().trim().max(80).default(""),
  rating: z.number().int().min(1).max(5),
  title: z.string().trim().max(120).default(""),
  body: z.string().trim().min(10, "Review text is too short").max(3000),
  image_url: imageUrl,
  vehicle_id: z.uuid().nullable(),
});
export type ReviewEditInput = z.input<typeof editSchema>;

const addSchema = editSchema.extend({
  source: z.enum(["google", "whatsapp", "in_person"]),
  submitted_at: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose the date the review was given"),
  is_verified: z.boolean(),
  is_published: z.boolean(),
  genuine: z.literal(true, { error: "Please confirm this is a genuine review from a real customer." }),
});
export type ReviewAddInput = z.input<typeof addSchema>;

export async function addReview(input: ReviewAddInput): Promise<ActionResult<null>> {
  return runAction(async () => {
    await assertRole("admin");
    const parsed = addSchema.parse(input);
    const { submitted_at, ...r } = parsed;
    delete (r as { genuine?: true }).genuine;
    const supabase = await createClient();
    check(await supabase.from("reviews").insert({ ...r, submitted_at: `${submitted_at}T12:00:00+05:30` }));
    refresh();
    return null;
  }, "Review added.");
}

export async function updateReview(id: string, input: ReviewEditInput): Promise<ActionResult<null>> {
  return runAction(async () => {
    await assertRole("admin");
    const r = editSchema.parse(input);
    const supabase = await createClient();
    check(await supabase.from("reviews").update(r).eq("id", uuid.parse(id)));
    refresh();
    return null;
  }, "Review saved.");
}

export async function setReviewPublished(id: string, published: boolean): Promise<ActionResult<null>> {
  return runAction(async () => {
    await assertRole("admin");
    const supabase = await createClient();
    check(await supabase.from("reviews").update({ is_published: published }).eq("id", uuid.parse(id)));
    refresh();
    return null;
  }, published ? "Review published." : "Review unpublished.");
}

export async function setReviewVerified(id: string, verified: boolean): Promise<ActionResult<null>> {
  return runAction(async () => {
    await assertRole("admin");
    const supabase = await createClient();
    check(await supabase.from("reviews").update({ is_verified: verified }).eq("id", uuid.parse(id)));
    refresh();
    return null;
  }, verified ? "Marked as a verified customer." : "Verification removed.");
}

export async function deleteReview(id: string): Promise<ActionResult<null>> {
  return runAction(async () => {
    await assertRole("admin");
    const supabase = await createClient();
    check(await supabase.from("reviews").delete().eq("id", uuid.parse(id)));
    refresh();
    return null;
  }, "Review deleted.");
}
