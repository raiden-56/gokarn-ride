"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { assertRole } from "@/lib/auth";
import { check, runAction, type ActionResult } from "@/lib/action";
import { createClient } from "@/lib/supabase/server";
import { GALLERY_CATEGORIES, TRUST_ICONS } from "./schemas";

const uuid = z.uuid();

function refresh() {
  revalidatePath("/admin/content");
  revalidatePath("/", "layout");
}

async function nextOrder(table: "faqs" | "gallery_images" | "trust_points") {
  const supabase = await createClient();
  const { data } = await supabase.from(table).select("sort_order").order("sort_order", { ascending: false }).limit(1).maybeSingle();
  return ((data as { sort_order: number } | null)?.sort_order ?? 0) + 1;
}

// ------------------------------------------------------------------ FAQs

const faqSchema = z.object({
  question: z.string().trim().min(5, "Question is required").max(300),
  answer: z.string().trim().min(5, "Answer is required").max(4000),
  category: z
    .string()
    .trim()
    .min(2)
    .max(40)
    .regex(/^[a-z0-9_-]+$/, "Use a lowercase word, e.g. payments"),
  is_published: z.boolean(),
});
export type FaqInput = z.input<typeof faqSchema>;

export async function saveFaq(id: string | null, input: FaqInput): Promise<ActionResult<null>> {
  return runAction(async () => {
    await assertRole("admin");
    const v = faqSchema.parse(input);
    const supabase = await createClient();
    if (id) check(await supabase.from("faqs").update(v).eq("id", uuid.parse(id)));
    else check(await supabase.from("faqs").insert({ ...v, sort_order: await nextOrder("faqs") }));
    refresh();
    return null;
  }, id ? "FAQ saved." : "FAQ added.");
}

export async function setFaqPublished(id: string, published: boolean): Promise<ActionResult<null>> {
  return runAction(async () => {
    await assertRole("admin");
    const supabase = await createClient();
    check(await supabase.from("faqs").update({ is_published: published }).eq("id", uuid.parse(id)));
    refresh();
    return null;
  }, published ? "FAQ published." : "FAQ hidden.");
}

export async function deleteFaq(id: string): Promise<ActionResult<null>> {
  return runAction(async () => {
    await assertRole("admin");
    const supabase = await createClient();
    check(await supabase.from("faqs").delete().eq("id", uuid.parse(id)));
    refresh();
    return null;
  }, "FAQ deleted.");
}

// ------------------------------------------------------------------ Gallery

const galleryMeta = z.object({
  caption: z.string().trim().max(200).default(""),
  category: z.enum(GALLERY_CATEGORIES),
  credit: z.string().trim().max(300).default(""),
  is_published: z.boolean(),
});

const galleryAdd = galleryMeta.extend({
  url: z.string().trim().min(1, "Upload an image or enter a URL").max(1000),
  storage_path: z.string().max(300).nullable(),
  width: z.number().int().positive().max(20000).nullable(),
  height: z.number().int().positive().max(20000).nullable(),
});
export type GalleryAddInput = z.input<typeof galleryAdd>;
export type GalleryMetaInput = z.input<typeof galleryMeta>;

export async function addGalleryImage(input: GalleryAddInput): Promise<ActionResult<null>> {
  return runAction(async () => {
    await assertRole("admin");
    const v = galleryAdd.parse(input);
    const supabase = await createClient();
    check(await supabase.from("gallery_images").insert({ ...v, sort_order: await nextOrder("gallery_images") }));
    refresh();
    return null;
  }, "Photo added to the gallery.");
}

export async function updateGalleryImage(id: string, input: GalleryMetaInput): Promise<ActionResult<null>> {
  return runAction(async () => {
    await assertRole("admin");
    const v = galleryMeta.parse(input);
    const supabase = await createClient();
    check(await supabase.from("gallery_images").update(v).eq("id", uuid.parse(id)));
    refresh();
    return null;
  }, "Photo details saved.");
}

export async function setGalleryPublished(id: string, published: boolean): Promise<ActionResult<null>> {
  return runAction(async () => {
    await assertRole("admin");
    const supabase = await createClient();
    check(await supabase.from("gallery_images").update({ is_published: published }).eq("id", uuid.parse(id)));
    refresh();
    return null;
  }, published ? "Photo published." : "Photo hidden.");
}

export async function deleteGalleryImage(id: string): Promise<ActionResult<null>> {
  return runAction(async () => {
    await assertRole("admin");
    const supabase = await createClient();
    const { data } = await supabase.from("gallery_images").select("storage_path").eq("id", uuid.parse(id)).maybeSingle();
    check(await supabase.from("gallery_images").delete().eq("id", id));
    if (data?.storage_path) await supabase.storage.from("media").remove([data.storage_path]);
    refresh();
    return null;
  }, "Photo deleted.");
}

// ------------------------------------------------------------------ Trust points

const trustSchema = z
  .object({
    title: z.string().trim().min(3, "Title is required").max(80),
    description: z.string().trim().max(300).default(""),
    icon: z.enum(TRUST_ICONS),
    is_published: z.boolean(),
    confirmed: z.boolean(),
  })
  .refine((v) => !v.is_published || v.confirmed, {
    message: "Tick “I confirm this claim is true and verified” to publish.",
    path: ["confirmed"],
  });
export type TrustInput = z.input<typeof trustSchema>;

export async function saveTrustPoint(id: string | null, input: TrustInput): Promise<ActionResult<null>> {
  return runAction(async () => {
    const user = await assertRole("admin");
    const { confirmed, ...v } = trustSchema.parse(input);
    const row = { ...v, ...(v.is_published && confirmed ? { verified_by: user.id } : {}) };
    const supabase = await createClient();
    if (id) check(await supabase.from("trust_points").update(row).eq("id", uuid.parse(id)));
    else check(await supabase.from("trust_points").insert({ ...row, sort_order: await nextOrder("trust_points") }));
    refresh();
    return null;
  }, id ? "Claim saved." : "Claim added.");
}

/** Publishing requires an explicit confirmation that the claim is true. */
export async function setTrustPublished(id: string, published: boolean, confirmed: boolean): Promise<ActionResult<null>> {
  return runAction(async () => {
    const user = await assertRole("admin");
    if (published && !confirmed) throw new Error("Confirm the claim is true and verified before publishing.");
    const supabase = await createClient();
    check(await supabase.from("trust_points").update(published ? { is_published: true, verified_by: user.id } : { is_published: false }).eq("id", uuid.parse(id)));
    refresh();
    return null;
  }, published ? "Claim published." : "Claim hidden from the website.");
}

export async function deleteTrustPoint(id: string): Promise<ActionResult<null>> {
  return runAction(async () => {
    await assertRole("admin");
    const supabase = await createClient();
    check(await supabase.from("trust_points").delete().eq("id", uuid.parse(id)));
    refresh();
    return null;
  }, "Claim deleted.");
}

// ------------------------------------------------------------------ WhatsApp templates

const templateSchema = z.object({
  name: z.string().trim().min(3, "Name is required").max(100),
  body: z.string().trim().min(10, "Message is too short").max(4000),
  description: z.string().trim().max(300).default(""),
  is_active: z.boolean(),
});
export type TemplateInput = z.input<typeof templateSchema>;

export async function saveWhatsappTemplate(id: string, input: TemplateInput): Promise<ActionResult<null>> {
  return runAction(async () => {
    const user = await assertRole("admin");
    const v = templateSchema.parse(input);
    const supabase = await createClient();
    check(await supabase.from("whatsapp_templates").update({ ...v, updated_by: user.id }).eq("id", uuid.parse(id)));
    revalidatePath("/admin/content");
    revalidatePath("/admin", "layout");
    return null;
  }, "Template saved.");
}
