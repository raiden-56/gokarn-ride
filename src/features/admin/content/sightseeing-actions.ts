"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { assertRole } from "@/lib/auth";
import { check, runAction, type ActionResult } from "@/lib/action";
import { createClient } from "@/lib/supabase/server";
import { destinationSchema, routeSchema, type DestinationInput, type RouteInput } from "./schemas";

const uuid = z.uuid();

function refresh(...paths: string[]) {
  revalidatePath("/admin/sightseeing");
  for (const p of paths) revalidatePath(p);
  revalidatePath("/", "layout");
}

async function friendlyUnique<T>(p: PromiseLike<{ data: T; error: { message: string; code?: string } | null }>, what: string): Promise<T> {
  const res = await p;
  if (res.error?.code === "23505" || res.error?.message.includes("duplicate key")) throw new Error(`Another ${what} already uses this slug.`);
  return check(res);
}

// ------------------------------------------------------------------ destinations

export async function saveDestination(input: DestinationInput, isNew: boolean): Promise<ActionResult<{ id: string }>> {
  return runAction(async () => {
    await assertRole("admin");
    const d = destinationSchema.parse(input);
    const supabase = await createClient();
    if (isNew) {
      const { data: last } = await supabase.from("destinations").select("display_order").order("display_order", { ascending: false }).limit(1).maybeSingle();
      await friendlyUnique(supabase.from("destinations").insert({ ...d, display_order: (last?.display_order ?? 0) + 1 }), "destination");
    } else {
      const { id, ...rest } = d;
      await friendlyUnique(supabase.from("destinations").update(rest).eq("id", id), "destination");
    }
    refresh(`/admin/sightseeing/destinations/${d.id}`);
    return { id: d.id };
  }, isNew ? "Destination created." : "Destination saved.");
}

export async function setDestinationPublished(id: string, published: boolean): Promise<ActionResult<null>> {
  return runAction(async () => {
    await assertRole("admin");
    const supabase = await createClient();
    check(await supabase.from("destinations").update({ is_published: published }).eq("id", uuid.parse(id)));
    refresh();
    return null;
  }, published ? "Destination published." : "Destination hidden from the website.");
}

export async function deleteDestination(id: string): Promise<ActionResult<null>> {
  return runAction(async () => {
    await assertRole("admin");
    const supabase = await createClient();
    const { data: images } = await supabase.from("destination_images").select("storage_path").eq("destination_id", uuid.parse(id));
    check(await supabase.from("destinations").delete().eq("id", id));
    const paths = (images ?? []).map((i: { storage_path: string | null }) => i.storage_path).filter((p): p is string => !!p);
    if (paths.length) await supabase.storage.from("media").remove(paths);
    refresh();
    return null;
  }, "Destination deleted.");
}

/** Saves a new order: display_order = position (1-based). Only changed rows are written. */
async function reorder(table: "destinations" | "sightseeing_routes" | "faqs" | "gallery_images" | "trust_points", ids: string[], column: "display_order" | "sort_order") {
  const parsed = z.array(z.uuid()).max(500).parse(ids);
  const supabase = await createClient();
  const { data } = await supabase.from(table).select(`id, ${column}`).in("id", parsed);
  const current = new Map((data ?? []).map((r) => [(r as unknown as { id: string }).id, (r as unknown as Record<string, number>)[column]]));
  for (const [i, id] of parsed.entries()) {
    if (current.get(id) === i + 1) continue;
    check(await supabase.from(table).update({ [column]: i + 1 }).eq("id", id));
  }
}

export async function reorderDestinations(ids: string[]): Promise<ActionResult<null>> {
  return runAction(async () => {
    await assertRole("admin");
    await reorder("destinations", ids, "display_order");
    refresh();
    return null;
  }, "Order saved.");
}

// ------------------------------------------------------------------ destination images

const imageSchema = z.object({
  url: z.string().trim().min(1).max(1000),
  storage_path: z.string().max(300).nullable().default(null),
  alt: z.string().trim().max(200).default(""),
  credit: z.string().trim().max(300).default(""),
});

export async function addDestinationImage(destinationId: string, input: z.input<typeof imageSchema>): Promise<ActionResult<null>> {
  return runAction(async () => {
    await assertRole("admin");
    const img = imageSchema.parse(input);
    const supabase = await createClient();
    const { data: last } = await supabase
      .from("destination_images")
      .select("sort_order")
      .eq("destination_id", uuid.parse(destinationId))
      .order("sort_order", { ascending: false })
      .limit(1)
      .maybeSingle();
    check(await supabase.from("destination_images").insert({ ...img, destination_id: destinationId, sort_order: (last?.sort_order ?? 0) + 1 }));
    refresh(`/admin/sightseeing/destinations/${destinationId}`);
    return null;
  }, "Image added.");
}

export async function updateDestinationImage(id: string, input: { alt: string; credit: string }, destinationId: string): Promise<ActionResult<null>> {
  return runAction(async () => {
    await assertRole("admin");
    const v = z.object({ alt: z.string().trim().max(200), credit: z.string().trim().max(300) }).parse(input);
    const supabase = await createClient();
    check(await supabase.from("destination_images").update(v).eq("id", uuid.parse(id)));
    refresh(`/admin/sightseeing/destinations/${destinationId}`);
    return null;
  }, "Image details saved.");
}

export async function moveDestinationImage(destinationId: string, ids: string[]): Promise<ActionResult<null>> {
  return runAction(async () => {
    await assertRole("admin");
    const parsed = z.array(z.uuid()).max(100).parse(ids);
    const supabase = await createClient();
    for (const [i, id] of parsed.entries()) {
      check(await supabase.from("destination_images").update({ sort_order: i + 1 }).eq("id", id).eq("destination_id", destinationId));
    }
    refresh(`/admin/sightseeing/destinations/${destinationId}`);
    return null;
  }, "Order saved.");
}

export async function deleteDestinationImage(id: string, destinationId: string): Promise<ActionResult<null>> {
  return runAction(async () => {
    await assertRole("admin");
    const supabase = await createClient();
    const { data } = await supabase.from("destination_images").select("storage_path").eq("id", uuid.parse(id)).maybeSingle();
    check(await supabase.from("destination_images").delete().eq("id", id));
    if (data?.storage_path) await supabase.storage.from("media").remove([data.storage_path]);
    refresh(`/admin/sightseeing/destinations/${destinationId}`);
    return null;
  }, "Image removed.");
}

// ------------------------------------------------------------------ routes

export async function saveRoute(input: RouteInput, isNew: boolean): Promise<ActionResult<{ id: string }>> {
  return runAction(async () => {
    await assertRole("admin");
    const r = routeSchema.parse(input);
    const supabase = await createClient();
    if (isNew) {
      const { data: last } = await supabase.from("sightseeing_routes").select("display_order").order("display_order", { ascending: false }).limit(1).maybeSingle();
      await friendlyUnique(supabase.from("sightseeing_routes").insert({ ...r, display_order: (last?.display_order ?? 0) + 1 }), "route");
    } else {
      const { id, ...rest } = r;
      await friendlyUnique(supabase.from("sightseeing_routes").update(rest).eq("id", id), "route");
    }
    refresh(`/admin/sightseeing/routes/${r.id}`);
    return { id: r.id };
  }, isNew ? "Route created." : "Route saved.");
}

export async function setRoutePublished(id: string, published: boolean): Promise<ActionResult<null>> {
  return runAction(async () => {
    await assertRole("admin");
    const supabase = await createClient();
    check(await supabase.from("sightseeing_routes").update({ is_published: published }).eq("id", uuid.parse(id)));
    refresh();
    return null;
  }, published ? "Route published." : "Route hidden from the website.");
}

export async function deleteRoute(id: string): Promise<ActionResult<null>> {
  return runAction(async () => {
    await assertRole("admin");
    const supabase = await createClient();
    check(await supabase.from("sightseeing_routes").delete().eq("id", uuid.parse(id)));
    refresh();
    return null;
  }, "Route deleted.");
}

export async function reorderRoutes(ids: string[]): Promise<ActionResult<null>> {
  return runAction(async () => {
    await assertRole("admin");
    await reorder("sightseeing_routes", ids, "display_order");
    refresh();
    return null;
  }, "Order saved.");
}

// ------------------------------------------------------------------ generic reorder (content tabs)

export async function reorderContent(table: "faqs" | "gallery_images" | "trust_points", ids: string[]): Promise<ActionResult<null>> {
  return runAction(async () => {
    await assertRole("admin");
    const t = z.enum(["faqs", "gallery_images", "trust_points"]).parse(table);
    await reorder(t, ids, "sort_order");
    revalidatePath("/admin/content");
    revalidatePath("/", "layout");
    return null;
  }, "Order saved.");
}
