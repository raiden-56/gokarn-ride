"use server";

import { revalidatePath } from "next/cache";
import { assertRole } from "@/lib/auth";
import { runAction, type ActionResult } from "@/lib/action";
import { createClient } from "@/lib/supabase/server";

const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif"];

/**
 * Uploads a public image (vehicles, destinations, gallery, reviews) to the
 * `media` bucket. FormData: file, folder (e.g. "vehicles/<id>").
 * Returns the public URL and storage path.
 */
export async function uploadMedia(formData: FormData): Promise<ActionResult<{ url: string; path: string }>> {
  return runAction(async () => {
    await assertRole("admin");
    const file = formData.get("file");
    const folder = String(formData.get("folder") ?? "misc").replace(/[^a-z0-9/_-]/gi, "").slice(0, 80) || "misc";
    if (!(file instanceof File)) throw new Error("Choose an image to upload.");
    if (!IMAGE_TYPES.includes(file.type)) throw new Error("Upload a JPG, PNG, WebP or AVIF image.");
    if (file.size > 8 * 1024 * 1024) throw new Error("Images must be under 8 MB.");
    const ext = file.type.split("/")[1].replace("jpeg", "jpg");
    const path = `${folder}/${crypto.randomUUID()}.${ext}`;
    const supabase = await createClient();
    const { error } = await supabase.storage.from("media").upload(path, file, { contentType: file.type, cacheControl: "31536000", upsert: false });
    if (error) throw new Error(error.message);
    const { data } = supabase.storage.from("media").getPublicUrl(path);
    return { url: data.publicUrl, path };
  }, "Image uploaded.");
}

export async function deleteMedia(path: string): Promise<ActionResult<null>> {
  return runAction(async () => {
    await assertRole("admin");
    const supabase = await createClient();
    const { error } = await supabase.storage.from("media").remove([path]);
    if (error) throw new Error(error.message);
    return null;
  });
}

/** Refresh every public page after content/pricing changes (ISR). */
export async function revalidatePublicSite() {
  revalidatePath("/", "layout");
}
