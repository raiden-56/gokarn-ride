"use server";

// Dynamic pricing administration: calendar prices, bulk updates, rules,
// delivery zones and extras. New prices only affect future quotations —
// confirmed bookings keep their stored price snapshot.

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { assertRole } from "@/lib/auth";
import { check, runAction, type ActionResult } from "@/lib/action";
import { createClient } from "@/lib/supabase/server";
import { addDaysToKey, dayOfWeek, daysBetweenKeys, zonedDateTime } from "@/lib/time";
import { resolveDailyRate } from "@/features/pricing/engine";
import type { PricingVehicle } from "@/features/pricing/types";
import { applyBulk, CALENDAR_CATEGORIES, toCalendarEntry, toPricingRule, toPricingVehicle } from "./mappers";

const uuid = z.uuid();
const dateKey = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a valid date");

function refreshPricing() {
  revalidatePath("/admin/pricing", "layout");
  revalidatePath("/admin/fleet");
  // Customers must see new prices immediately.
  revalidatePath("/", "layout");
}

// ---------------------------------------------------------------- calendar

const daySchema = z.object({
  vehicle_ids: z.array(uuid).min(1, "Choose at least one vehicle").max(100),
  date: dateKey,
  price: z.number().min(0, "Price must be 0 or more").max(1_000_000),
  category: z.enum(CALENDAR_CATEGORIES),
  label: z.string().trim().max(60),
  promotion: z.string().trim().max(120),
});

export async function setDayPrice(raw: unknown): Promise<ActionResult<number>> {
  return runAction(async () => {
    const user = await assertRole("admin");
    const d = daySchema.parse(raw);
    const supabase = await createClient();
    const rows = d.vehicle_ids.map((vehicle_id) => ({
      vehicle_id,
      date: d.date,
      price: Math.round(d.price),
      category: d.category,
      label: d.label,
      promotion: d.promotion,
      created_by: user.id,
    }));
    check(await supabase.from("pricing_calendar").upsert(rows, { onConflict: "vehicle_id,date" }));
    refreshPricing();
    return rows.length;
  }, "Price published. New quotations use it right away.");
}

export async function clearDayPrices(raw: unknown): Promise<ActionResult<number>> {
  return runAction(async () => {
    await assertRole("admin");
    const d = z.object({ vehicle_ids: z.array(uuid).min(1).max(100), dates: z.array(dateKey).min(1).max(400) }).parse(raw);
    const supabase = await createClient();
    const res = check(await supabase.from("pricing_calendar").delete().in("vehicle_id", d.vehicle_ids).in("date", d.dates).select("id")) as unknown[];
    refreshPricing();
    return res.length;
  }, "Custom price cleared. Rules and base rates apply again.");
}

// ---------------------------------------------------------------- bulk update

const bulkSchema = z
  .object({
    vehicle_ids: z.array(uuid).min(1, "Choose at least one vehicle").max(100),
    dates: z.array(dateKey).max(400).optional(),
    from: dateKey.optional(),
    to: dateKey.optional(),
    weekdays: z.array(z.number().int().min(0).max(6)).max(7),
    mode: z.enum(["fixed", "percent", "flat"]),
    value: z.number().min(-1_000_000).max(1_000_000),
    category: z.union([z.enum(CALENDAR_CATEGORIES), z.literal("keep")]),
    label: z.string().trim().max(60),
    promotion: z.string().trim().max(120),
  })
  .superRefine((b, ctx) => {
    if (!b.dates?.length) {
      if (!b.from || !b.to) ctx.addIssue({ code: "custom", message: "Choose a date range", path: ["from"] });
      else if (b.to < b.from) ctx.addIssue({ code: "custom", message: "End date must be after the start date", path: ["to"] });
      else if (daysBetweenKeys(b.from, b.to) > 366) ctx.addIssue({ code: "custom", message: "Update at most one year at a time", path: ["to"] });
    }
    if (b.mode === "fixed" && b.value < 0) ctx.addIssue({ code: "custom", message: "A fixed price cannot be negative", path: ["value"] });
    if (b.mode === "percent" && b.value < -100) ctx.addIssue({ code: "custom", message: "A discount cannot exceed 100%", path: ["value"] });
  });

export interface BulkPreviewRow {
  vehicle_id: string;
  vehicle_name: string;
  date: string;
  old_price: number;
  old_source: "calendar" | "rule" | "base";
  old_category: string;
  new_price: number;
  category: string;
  label: string;
  promotion: string;
}

async function computeBulk(raw: unknown): Promise<BulkPreviewRow[]> {
  const b = bulkSchema.parse(raw);
  let dates: string[];
  if (b.dates?.length) {
    dates = [...new Set(b.dates)].sort();
  } else {
    dates = [];
    for (let k = b.from!; k <= b.to!; k = addDaysToKey(k, 1)) dates.push(k);
  }
  if (b.weekdays.length) dates = dates.filter((d) => b.weekdays.includes(dayOfWeek(d)));
  if (!dates.length) throw new Error("No dates match the selected range and weekdays.");
  if (dates.length * b.vehicle_ids.length > 3000) throw new Error("That is too many prices at once. Choose a shorter range or fewer vehicles.");

  const supabase = await createClient();
  const [vehicles, rules, cal] = await Promise.all([
    supabase.from("vehicles").select("*").in("id", b.vehicle_ids).is("archived_at", null),
    supabase.from("pricing_rules").select("*").neq("status", "archived").eq("is_active", true),
    supabase.from("pricing_calendar").select("vehicle_id,date,price,category,label,promotion").in("vehicle_id", b.vehicle_ids).gte("date", dates[0]).lte("date", dates[dates.length - 1]),
  ]);
  if (vehicles.error) throw new Error(vehicles.error.message);
  const ruleRows = (rules.data ?? []).map(toPricingRule);
  const calRows = (cal.data ?? []).map(toCalendarEntry);
  const now = new Date();
  const out: BulkPreviewRow[] = [];
  const vs: PricingVehicle[] = (vehicles.data ?? []).map(toPricingVehicle);
  for (const v of vs) {
    for (const date of dates) {
      const cur = resolveDailyRate(v, date, ruleRows, calRows, now);
      const existing = calRows.find((c) => c.vehicle_id === v.id && c.date === date);
      const keepCategory = (CALENDAR_CATEGORIES as readonly string[]).includes(cur.category) ? cur.category : "custom";
      out.push({
        vehicle_id: v.id,
        vehicle_name: v.name,
        date,
        old_price: cur.rate,
        old_source: cur.source,
        old_category: cur.category,
        new_price: applyBulk(cur.rate, b.mode, b.value),
        category: b.category === "keep" ? keepCategory : b.category,
        label: b.label || existing?.label || (cur.source === "rule" ? (cur.rule_name ?? "") : ""),
        promotion: b.promotion || existing?.promotion || "",
      });
    }
  }
  return out;
}

export async function previewBulkUpdate(raw: unknown): Promise<ActionResult<BulkPreviewRow[]>> {
  return runAction(async () => {
    await assertRole("admin");
    return computeBulk(raw);
  });
}

export async function applyBulkUpdate(raw: unknown): Promise<ActionResult<number>> {
  return runAction(async () => {
    const user = await assertRole("admin");
    // Recomputed on the server from current data: client numbers are never trusted.
    const rows = await computeBulk(raw);
    const supabase = await createClient();
    const payload = rows.map((r) => ({
      vehicle_id: r.vehicle_id,
      date: r.date,
      price: r.new_price,
      category: r.category,
      label: r.label,
      promotion: r.promotion,
      created_by: user.id,
    }));
    for (let i = 0; i < payload.length; i += 500) {
      check(await supabase.from("pricing_calendar").upsert(payload.slice(i, i + 500), { onConflict: "vehicle_id,date" }));
    }
    refreshPricing();
    return payload.length;
  });
}

// ---------------------------------------------------------------- rules

const RULE_TYPES = ["weekday", "weekend", "day_of_week", "holiday", "festival", "long_weekend", "season", "custom_range", "demand", "duration_discount"] as const;
const localDateTime = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/);

const ruleSchema = z
  .object({
    id: uuid.optional(),
    name: z.string().trim().min(2, "Give the rule a name").max(80),
    vehicle_id: uuid.nullable(),
    rule_type: z.enum(RULE_TYPES),
    adjustment: z.enum(["fixed_price", "percent", "flat_add"]),
    value: z.number().min(-1_000_000).max(1_000_000),
    days_of_week: z.array(z.number().int().min(0).max(6)).max(7),
    start_date: dateKey.nullable(),
    end_date: dateKey.nullable(),
    min_days: z.number().int().min(1).max(365).nullable(),
    priority: z.number().int().min(-100).max(1000),
    status: z.enum(["draft", "published"]),
    effective_from: localDateTime.nullable(),
    is_active: z.boolean(),
    notes: z.string().trim().max(1000),
  })
  .superRefine((r, ctx) => {
    const needsDays = ["weekday", "weekend", "day_of_week"].includes(r.rule_type);
    const needsRange = ["holiday", "festival", "long_weekend", "season", "custom_range"].includes(r.rule_type);
    if (needsDays && r.days_of_week.length === 0) ctx.addIssue({ code: "custom", message: "Choose the days this rule applies to", path: ["days_of_week"] });
    if (needsRange && (!r.start_date || !r.end_date)) ctx.addIssue({ code: "custom", message: "Choose the start and end dates", path: ["start_date"] });
    if (r.start_date && r.end_date && r.end_date < r.start_date) ctx.addIssue({ code: "custom", message: "End date must be on or after the start date", path: ["end_date"] });
    if (r.rule_type === "duration_discount") {
      if (!r.min_days || r.min_days < 2) ctx.addIssue({ code: "custom", message: "Duration discounts need a minimum of 2+ days", path: ["min_days"] });
      if (r.adjustment === "fixed_price") ctx.addIssue({ code: "custom", message: "Use a percentage or a flat amount off", path: ["adjustment"] });
    }
    if (r.adjustment === "fixed_price" && r.value < 0) ctx.addIssue({ code: "custom", message: "A fixed price cannot be negative", path: ["value"] });
    if (r.adjustment === "percent" && (r.value < -100 || r.value > 500)) ctx.addIssue({ code: "custom", message: "Use a percentage between -100 and 500", path: ["value"] });
  });

export async function saveRule(raw: unknown): Promise<ActionResult<{ id: string }>> {
  return runAction(async () => {
    const user = await assertRole("admin");
    const { id, effective_from, ...r } = ruleSchema.parse(raw);
    const row = {
      ...r,
      days_of_week: r.days_of_week.length ? r.days_of_week : null,
      min_days: r.rule_type === "duration_discount" ? r.min_days : null,
      effective_from: effective_from ? zonedDateTime(effective_from.slice(0, 10), effective_from.slice(11, 16)).toISOString() : new Date().toISOString(),
    };
    const supabase = await createClient();
    let ruleId = id;
    if (id) {
      check(await supabase.from("pricing_rules").update(row).eq("id", id));
    } else {
      const created = check(await supabase.from("pricing_rules").insert({ ...row, created_by: user.id }).select("id").single()) as { id: string };
      ruleId = created.id;
    }
    refreshPricing();
    return { id: ruleId! };
  }, "Rule saved.");
}

export async function setRuleStatus(id: string, status: "draft" | "published" | "archived"): Promise<ActionResult<null>> {
  return runAction(
    async () => {
      await assertRole("admin");
      const s = z.enum(["draft", "published", "archived"]).parse(status);
      const supabase = await createClient();
      const patch: Record<string, unknown> = { status: s };
      if (s === "published") {
        // Publishing now: keep a future schedule if one was set.
        const cur = await supabase.from("pricing_rules").select("effective_from").eq("id", uuid.parse(id)).single();
        if (!cur.data || new Date(cur.data.effective_from) < new Date()) patch.effective_from = new Date().toISOString();
      }
      check(await supabase.from("pricing_rules").update(patch).eq("id", uuid.parse(id)));
      refreshPricing();
      return null;
    },
    status === "published" ? "Rule published." : status === "archived" ? "Rule archived." : "Rule moved to drafts.",
  );
}

export async function setRuleActive(id: string, active: boolean): Promise<ActionResult<null>> {
  return runAction(async () => {
    await assertRole("admin");
    const supabase = await createClient();
    check(await supabase.from("pricing_rules").update({ is_active: z.boolean().parse(active) }).eq("id", uuid.parse(id)));
    refreshPricing();
    return null;
  }, active ? "Rule switched on." : "Rule paused.");
}

// ---------------------------------------------------------------- delivery zones

const zoneSchema = z.object({
  id: uuid.optional(),
  name: z.string().trim().min(2, "Enter a zone name").max(80),
  description: z.string().trim().max(500),
  areas: z.array(z.string().trim().min(1).max(60)).max(40),
  approx_distance_km: z.number().min(0).max(500).nullable(),
  delivery_fee: z.number().min(0).max(100_000),
  collection_fee: z.number().min(0).max(100_000),
  min_rental_hours: z.number().int().min(1).max(720).nullable(),
  is_active: z.boolean(),
  sort_order: z.number().int().min(0).max(9999),
});

export async function saveZone(raw: unknown): Promise<ActionResult<null>> {
  return runAction(async () => {
    await assertRole("admin");
    const { id, ...z } = zoneSchema.parse(raw);
    const supabase = await createClient();
    if (id) check(await supabase.from("delivery_zones").update(z).eq("id", id));
    else check(await supabase.from("delivery_zones").insert(z));
    refreshPricing();
    return null;
  }, "Delivery zone saved.");
}

export async function setZoneActive(id: string, active: boolean): Promise<ActionResult<null>> {
  return runAction(async () => {
    await assertRole("admin");
    const supabase = await createClient();
    check(await supabase.from("delivery_zones").update({ is_active: active }).eq("id", uuid.parse(id)));
    refreshPricing();
    return null;
  }, active ? "Zone is now offered." : "Zone hidden from customers.");
}

export async function deleteZone(id: string): Promise<ActionResult<null>> {
  return runAction(async () => {
    await assertRole("admin");
    const supabase = await createClient();
    const zid = uuid.parse(id);
    const { count } = await supabase.from("bookings").select("id", { count: "exact", head: true }).or(`pickup_zone_id.eq.${zid},return_zone_id.eq.${zid}`);
    if ((count ?? 0) > 0) throw new Error("This zone is used by existing bookings. Switch it off instead of deleting it.");
    check(await supabase.from("delivery_zones").delete().eq("id", zid));
    refreshPricing();
    return null;
  }, "Delivery zone deleted.");
}

// ---------------------------------------------------------------- extras

const extraSchema = z.object({
  id: uuid.optional(),
  name: z.string().trim().min(2, "Enter a name").max(80),
  description: z.string().trim().max(500),
  price: z.number().min(0).max(100_000),
  per_day: z.boolean(),
  max_quantity: z.number().int().min(1).max(10),
  is_active: z.boolean(),
  sort_order: z.number().int().min(0).max(9999),
});

export async function saveExtra(raw: unknown): Promise<ActionResult<null>> {
  return runAction(async () => {
    await assertRole("admin");
    const { id, ...e } = extraSchema.parse(raw);
    const supabase = await createClient();
    if (id) check(await supabase.from("rental_extras").update(e).eq("id", id));
    else check(await supabase.from("rental_extras").insert(e));
    refreshPricing();
    return null;
  }, "Extra saved.");
}

export async function setExtraActive(id: string, active: boolean): Promise<ActionResult<null>> {
  return runAction(async () => {
    await assertRole("admin");
    const supabase = await createClient();
    check(await supabase.from("rental_extras").update({ is_active: active }).eq("id", uuid.parse(id)));
    refreshPricing();
    return null;
  }, active ? "Extra is now offered." : "Extra hidden from customers.");
}

export async function deleteExtra(id: string): Promise<ActionResult<null>> {
  return runAction(async () => {
    await assertRole("admin");
    const supabase = await createClient();
    const eid = uuid.parse(id);
    const { count } = await supabase.from("bookings").select("id", { count: "exact", head: true }).contains("extras", JSON.stringify([{ extra_id: eid }]));
    if ((count ?? 0) > 0) throw new Error("This extra appears on existing bookings. Switch it off instead of deleting it.");
    check(await supabase.from("rental_extras").delete().eq("id", eid));
    refreshPricing();
    return null;
  }, "Extra deleted.");
}
