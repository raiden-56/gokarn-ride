"use server";

// Fleet management: vehicle models, photos, physical units and maintenance.
// Every action checks the role first; RLS and DB triggers (audit) apply too.

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { assertRole } from "@/lib/auth";
import { check, runAction, type ActionResult } from "@/lib/action";
import { createClient } from "@/lib/supabase/server";
import { zonedDateTime } from "@/lib/time";

const uuid = z.uuid();
const money = z.number().min(0, "Must be 0 or more").max(1_000_000);
const optMoney = money.nullable();
const optInt = (min: number, max: number) => z.number().int().min(min).max(max).nullable();

function refreshFleet(vehicleId?: string) {
  revalidatePath("/admin/fleet");
  if (vehicleId) revalidatePath(`/admin/fleet/${vehicleId}`);
  revalidatePath("/admin/pricing");
  // Vehicles, photos and prices are public: refresh the website too.
  revalidatePath("/", "layout");
}

// ---------------------------------------------------------------- vehicles

const vehicleSchema = z.object({
  id: uuid.optional(),
  name: z.string().trim().min(2, "Enter the vehicle name").max(80),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .min(2, "Enter a URL slug")
    .max(80)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use lowercase letters, numbers and dashes"),
  brand: z.string().trim().min(1, "Enter the brand").max(40),
  model: z.string().trim().max(60),
  category_id: uuid.nullable(),
  vehicle_type: z.enum(["scooter", "motorcycle"]),
  transmission: z.enum(["automatic", "manual"]),
  engine_cc: optInt(1, 3000),
  seats: z.number().int().min(1).max(3),
  helmets_included: z.number().int().min(0).max(2),
  fuel_type: z.string().trim().min(1).max(30),
  mileage_kmpl: z.number().min(0).max(500).nullable(),
  fuel_capacity_l: z.number().min(0).max(99).nullable(),
  top_speed_kmph: optInt(1, 400),
  weight_kg: optInt(1, 1000),
  description: z.string().trim().max(4000),
  features: z.array(z.string().trim().min(1).max(80)).max(30),
  base_daily_rate: money.refine((n) => n > 0, "Daily rate must be more than 0"),
  hourly_rate: optMoney,
  weekly_rate: optMoney,
  monthly_rate: optMoney,
  security_deposit: money,
  min_rental_hours: optInt(1, 720),
  is_featured: z.boolean(),
  is_published: z.boolean(),
  display_order: z.number().int().min(0).max(9999),
});
export type VehicleInput = z.infer<typeof vehicleSchema>;

export async function saveVehicle(raw: unknown): Promise<ActionResult<{ id: string }>> {
  return runAction(async () => {
    const user = await assertRole("admin");
    const { id, ...v } = vehicleSchema.parse(raw);
    const supabase = await createClient();
    const dupe = await supabase.from("vehicles").select("id").eq("slug", v.slug).maybeSingle();
    if (dupe.data && dupe.data.id !== id) throw new Error("Another vehicle already uses this URL slug.");
    let vehicleId = id;
    if (id) {
      check(await supabase.from("vehicles").update(v).eq("id", id));
    } else {
      const row = check(await supabase.from("vehicles").insert({ ...v, created_by: user.id }).select("id").single());
      vehicleId = (row as { id: string }).id;
    }
    refreshFleet(vehicleId);
    return { id: vehicleId! };
  }, "Vehicle saved.");
}

export async function setVehicleFlags(
  id: string,
  flags: { is_featured?: boolean; is_published?: boolean },
): Promise<ActionResult<null>> {
  return runAction(async () => {
    await assertRole("admin");
    const parsed = z.object({ is_featured: z.boolean().optional(), is_published: z.boolean().optional() }).parse(flags);
    const supabase = await createClient();
    check(await supabase.from("vehicles").update(parsed).eq("id", uuid.parse(id)));
    refreshFleet(id);
    return null;
  }, "Updated.");
}

export async function archiveVehicle(id: string, archive: boolean): Promise<ActionResult<null>> {
  return runAction(async () => {
    await assertRole("admin");
    const supabase = await createClient();
    const vehicleId = uuid.parse(id);
    if (archive) {
      const { count } = await supabase
        .from("bookings")
        .select("id", { count: "exact", head: true })
        .eq("vehicle_id", vehicleId)
        .in("status", ["new_request", "pending_confirmation", "quotation_sent", "awaiting_payment", "confirmed", "handed_over", "active"]);
      if ((count ?? 0) > 0) throw new Error(`This vehicle has ${count} open booking(s). Finish or cancel them before archiving.`);
    }
    check(
      await supabase
        .from("vehicles")
        .update(archive ? { archived_at: new Date().toISOString(), is_published: false, is_featured: false } : { archived_at: null })
        .eq("id", vehicleId),
    );
    refreshFleet(vehicleId);
    return null;
  }, archive ? "Vehicle archived and hidden from the website." : "Vehicle restored. Publish it when ready.");
}

// ---------------------------------------------------------------- images

export async function addVehicleImage(vehicleId: string, url: string, path: string, alt = ""): Promise<ActionResult<null>> {
  return runAction(async () => {
    await assertRole("admin");
    const id = uuid.parse(vehicleId);
    const supabase = await createClient();
    const existing = check(await supabase.from("vehicle_images").select("id,sort_order,is_primary").eq("vehicle_id", id)) as {
      sort_order: number;
      is_primary: boolean;
    }[];
    const nextOrder = existing.reduce((m, r) => Math.max(m, r.sort_order), -1) + 1;
    check(
      await supabase.from("vehicle_images").insert({
        vehicle_id: id,
        url: z.url().parse(url),
        storage_path: z.string().max(300).parse(path),
        alt: z.string().max(200).parse(alt),
        sort_order: nextOrder,
        is_primary: !existing.some((r) => r.is_primary),
      }),
    );
    refreshFleet(id);
    return null;
  });
}

export async function setPrimaryImage(vehicleId: string, imageId: string): Promise<ActionResult<null>> {
  return runAction(async () => {
    await assertRole("admin");
    const supabase = await createClient();
    check(await supabase.from("vehicle_images").update({ is_primary: false }).eq("vehicle_id", uuid.parse(vehicleId)));
    check(await supabase.from("vehicle_images").update({ is_primary: true }).eq("id", uuid.parse(imageId)));
    refreshFleet(vehicleId);
    return null;
  }, "Cover photo updated.");
}

export async function reorderImages(vehicleId: string, orderedIds: string[]): Promise<ActionResult<null>> {
  return runAction(async () => {
    await assertRole("admin");
    const ids = z.array(uuid).max(50).parse(orderedIds);
    const supabase = await createClient();
    await Promise.all(
      ids.map(async (id, i) => check(await supabase.from("vehicle_images").update({ sort_order: i }).eq("id", id).eq("vehicle_id", vehicleId))),
    );
    refreshFleet(vehicleId);
    return null;
  });
}

export async function updateImageAlt(imageId: string, alt: string): Promise<ActionResult<null>> {
  return runAction(async () => {
    await assertRole("admin");
    const supabase = await createClient();
    const row = check(
      await supabase.from("vehicle_images").update({ alt: z.string().trim().max(200).parse(alt) }).eq("id", uuid.parse(imageId)).select("vehicle_id").single(),
    ) as { vehicle_id: string };
    refreshFleet(row.vehicle_id);
    return null;
  }, "Description saved.");
}

export async function deleteVehicleImage(imageId: string): Promise<ActionResult<null>> {
  return runAction(async () => {
    await assertRole("admin");
    const supabase = await createClient();
    const img = check(await supabase.from("vehicle_images").select("*").eq("id", uuid.parse(imageId)).single()) as {
      vehicle_id: string;
      storage_path: string | null;
      is_primary: boolean;
    };
    check(await supabase.from("vehicle_images").delete().eq("id", imageId));
    if (img.storage_path) await supabase.storage.from("media").remove([img.storage_path]);
    if (img.is_primary) {
      const next = await supabase.from("vehicle_images").select("id").eq("vehicle_id", img.vehicle_id).order("sort_order").limit(1).maybeSingle();
      if (next.data) await supabase.from("vehicle_images").update({ is_primary: true }).eq("id", next.data.id);
    }
    refreshFleet(img.vehicle_id);
    return null;
  }, "Photo deleted.");
}

// ---------------------------------------------------------------- units

const dateKey = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use a valid date")
  .nullable();

const unitSchema = z.object({
  id: uuid.optional(),
  vehicle_id: uuid,
  registration_number: z
    .string()
    .trim()
    .toUpperCase()
    .min(4, "Enter the registration number")
    .max(20)
    .transform((s) => s.replace(/\s+/g, " ")),
  nickname: z.string().trim().max(40),
  color: z.string().trim().max(30),
  year: optInt(1990, 2100),
  odometer_km: z.number().int().min(0).max(2_000_000),
  fuel_level: z.enum(["empty", "quarter", "half", "three_quarter", "full"]),
  insurance_valid_until: dateKey,
  puc_valid_until: dateKey,
  last_service_at: dateKey,
  notes: z.string().trim().max(2000),
});
export type UnitInput = z.infer<typeof unitSchema>;

export async function saveUnit(raw: unknown): Promise<ActionResult<{ id: string }>> {
  return runAction(async () => {
    await assertRole("admin");
    const { id, ...u } = unitSchema.parse(raw);
    const supabase = await createClient();
    let unitId = id;
    if (id) {
      check(await supabase.from("fleet_units").update(u).eq("id", id));
    } else {
      const row = check(await supabase.from("fleet_units").insert(u).select("id").single()) as { id: string };
      unitId = row.id;
    }
    refreshFleet(u.vehicle_id);
    return { id: unitId! };
  }, "Unit saved.");
}

export async function setUnitStatus(unitId: string, status: "available" | "maintenance" | "inactive"): Promise<ActionResult<null>> {
  return runAction(async () => {
    await assertRole("admin");
    const next = z.enum(["available", "maintenance", "inactive"]).parse(status);
    const supabase = await createClient();
    const unit = check(await supabase.from("fleet_units").select("id,vehicle_id,status").eq("id", uuid.parse(unitId)).single()) as {
      vehicle_id: string;
      status: string;
    };
    if (unit.status === "rented") throw new Error("This unit is out on a rental. Its status changes when the return is recorded.");
    if (next !== "available") {
      const { count } = await supabase
        .from("vehicle_availability")
        .select("id", { count: "exact", head: true })
        .eq("unit_id", unitId)
        .eq("active", true)
        .in("kind", ["hold", "reservation"])
        .gt("expires_at", new Date().toISOString());
      const { count: resCount } = await supabase
        .from("vehicle_availability")
        .select("id", { count: "exact", head: true })
        .eq("unit_id", unitId)
        .eq("active", true)
        .eq("kind", "reservation");
      if ((count ?? 0) + (resCount ?? 0) > 0) {
        throw new Error("This unit has an active hold or reservation. Reassign those bookings first, or use a dated maintenance block.");
      }
    }
    check(await supabase.from("fleet_units").update({ status: next }).eq("id", unitId));
    refreshFleet(unit.vehicle_id);
    return null;
  }, "Unit status updated.");
}

export async function archiveUnit(unitId: string): Promise<ActionResult<null>> {
  return runAction(async () => {
    await assertRole("admin");
    const supabase = await createClient();
    const unit = check(await supabase.from("fleet_units").select("vehicle_id,status").eq("id", uuid.parse(unitId)).single()) as {
      vehicle_id: string;
      status: string;
    };
    if (unit.status === "rented") throw new Error("This unit is out on a rental and cannot be archived.");
    const { count } = await supabase
      .from("vehicle_availability")
      .select("id", { count: "exact", head: true })
      .eq("unit_id", unitId)
      .eq("active", true)
      .in("kind", ["hold", "reservation", "rental"]);
    if ((count ?? 0) > 0) throw new Error("This unit still has active holds or reservations. Reassign them first.");
    check(await supabase.from("fleet_units").update({ archived_at: new Date().toISOString(), status: "inactive" }).eq("id", unitId));
    refreshFleet(unit.vehicle_id);
    return null;
  }, "Unit archived.");
}

// ---------------------------------------------------------------- maintenance

const localDateTime = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/, "Choose a date and time");
const toUtc = (v: string) => zonedDateTime(v.slice(0, 10), v.slice(11, 16)).toISOString();

const maintenanceSchema = z
  .object({
    unit_id: uuid,
    starts_at: localDateTime,
    ends_at: localDateTime,
    reason: z.string().trim().min(3, "Describe the work").max(200),
    service_type: z.enum(["service", "repair", "inspection", "tyres", "insurance", "cleaning", "other"]),
    cost: z.number().min(0).max(1_000_000).nullable(),
    notes: z.string().trim().max(2000),
  })
  .refine((m) => m.ends_at > m.starts_at, { message: "End must be after start", path: ["ends_at"] });

export async function createMaintenance(raw: unknown): Promise<ActionResult<{ id: string }>> {
  return runAction(async () => {
    await assertRole("admin");
    const m = maintenanceSchema.parse(raw);
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("create_maintenance_block", {
      p: {
        unit_id: m.unit_id,
        starts_at: toUtc(m.starts_at),
        ends_at: toUtc(m.ends_at),
        reason: m.reason,
        service_type: m.service_type,
        cost: m.cost === null ? "" : String(m.cost),
        notes: m.notes,
      },
    });
    if (error) {
      if (error.message.includes("CONFLICTS_WITH_BOOKING")) {
        throw new Error(
          "This unit is held, reserved or out on a rental during that period. Pick other dates, or reassign the booking to another unit first.",
        );
      }
      throw new Error(error.message);
    }
    const unit = await supabase.from("fleet_units").select("vehicle_id").eq("id", m.unit_id).single();
    refreshFleet(unit.data?.vehicle_id);
    return { id: data as string };
  }, "Maintenance scheduled. The unit is blocked for that period.");
}

export async function completeMaintenance(blockId: string, cost: number | null, notes: string | null): Promise<ActionResult<null>> {
  return runAction(async () => {
    await assertRole("admin");
    const supabase = await createClient();
    const id = uuid.parse(blockId);
    const { error } = await supabase.rpc("complete_maintenance_block", {
      p_block_id: id,
      p_cost: z.number().min(0).max(1_000_000).nullable().parse(cost),
      p_notes: notes?.trim() ? z.string().max(2000).parse(notes.trim()) : null,
    });
    if (error) throw new Error(error.message);
    const block = await supabase.from("maintenance_blocks").select("unit_id, fleet_units(vehicle_id)").eq("id", id).single();
    const vehicleId = (block.data as { fleet_units?: { vehicle_id: string } | null } | null)?.fleet_units?.vehicle_id;
    refreshFleet(vehicleId);
    return null;
  }, "Maintenance completed. The unit is free again.");
}
