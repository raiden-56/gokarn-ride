/**
 * End-to-end booking lifecycle against the LOCAL Supabase stack.
 *
 * Walks the acceptance scenarios: request → admin sees it → quote change →
 * approve (hold) → overlapping booking blocked → UPI advance recorded →
 * verified → confirmed → delivery → handover → active → late return with
 * extra charges → deposit settlement/refund → completed → history.
 * Also checks role boundaries (anon, staff) enforced by the database.
 *
 * Runs twice:
 *  - against the LOCAL Supabase stack (needs `npm run db:start`, `npm run db:reset`
 *    and `npm run seed:users`; skipped when it is not reachable), and
 *  - against the built-in demo database (src/lib/demo), which replays the same
 *    migrations in-process, so the hosted demo is held to the same rules.
 */
import { config } from "dotenv";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, it } from "vitest";
import { buildDemoClient } from "../src/lib/demo/client-core";
import { checkPassword } from "../src/lib/demo/auth";

config({ path: ".env.local" });

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
const isLocal = /^https?:\/\/(127\.0\.0\.1|localhost)/.test(URL);

const ADMIN = { email: process.env.DEV_SUPER_ADMIN_EMAIL ?? "admin@gokarnaride.local", password: process.env.DEV_SUPER_ADMIN_PASSWORD ?? "Gokarna@123" };
const STAFF = { email: process.env.DEV_STAFF_EMAIL ?? "staff@gokarnaride.local", password: process.env.DEV_STAFF_PASSWORD ?? "Staff@12345" };

const opts = { auth: { persistSession: false, autoRefreshToken: false } };

async function reachable(): Promise<boolean> {
  if (!isLocal || !ANON || !SERVICE) return false;
  try {
    const res = await fetch(`${URL}/auth/v1/health`, { headers: { apikey: ANON } });
    return res.ok;
  } catch {
    return false;
  }
}

async function signedIn(creds: { email: string; password: string }): Promise<SupabaseClient> {
  const client = createClient(URL, ANON, opts);
  const { error } = await client.auth.signInWithPassword(creds);
  if (error) throw new Error(`Sign-in failed for ${creds.email}: ${error.message} — run npm run seed:users`);
  return client;
}

/** Throws with the database message so failures are readable. */
async function ok<T>(p: PromiseLike<{ data: T; error: { message: string } | null }>): Promise<T> {
  const { data, error } = await p;
  if (error) throw new Error(error.message);
  return data;
}
async function fails(p: PromiseLike<{ error: { message: string } | null }>): Promise<string> {
  const { error } = await p;
  expect(error, "expected the database to refuse this call").not.toBeNull();
  return error!.message;
}

interface Backend {
  service(): SupabaseClient;
  anon(): SupabaseClient;
  signedIn(creds: { email: string; password: string }): Promise<SupabaseClient>;
}

const supabaseBackend: Backend = {
  service: () => createClient(URL, SERVICE, opts),
  anon: () => createClient(URL, ANON, opts),
  signedIn,
};

const demoBackend: Backend = {
  service: () => buildDemoClient({ role: "service_role" }),
  anon: () => buildDemoClient({ role: "anon" }),
  async signedIn(creds) {
    const { user, error } = await checkPassword(creds.email, creds.password);
    if (!user) throw new Error(`Demo sign-in failed for ${creds.email}: ${error}`);
    return buildDemoClient({ role: "authenticated", userId: user.id, email: user.email });
  },
};

const run = await reachable();
(run ? describe : describe.skip)("booking lifecycle (local Supabase)", () => lifecycle(supabaseBackend));
describe("booking lifecycle (built-in demo database)", () => lifecycle(demoBackend));

function lifecycle(backend: Backend) {
  let service: SupabaseClient;
  let anon: SupabaseClient;
  let admin: SupabaseClient;
  let staff: SupabaseClient;
  let vehicleId: string;
  let unitId: string;
  let zoneId: string;
  let staffId: string;

  // A unique far-future window per run so repeated runs never collide.
  const offsetDays = 400 + Math.floor(Math.random() * 3000);
  const pickupAt = new Date(Date.now() + offsetDays * 86_400_000);
  pickupAt.setUTCHours(3, 30, 0, 0); // 09:00 IST
  const returnAt = new Date(pickupAt.getTime() + 2 * 86_400_000);
  const phone = `9${String(Math.floor(Math.random() * 1e9)).padStart(9, "0")}`;

  function quote(total: number, deposit = 1000) {
    return {
      chargeable_days: 2,
      rental_amount: total - 100,
      delivery_amount: 100,
      extras_amount: 0,
      discount_amount: 0,
      adjustment_amount: 0,
      total_amount: total,
      deposit_amount: deposit,
      advance_required: Math.max(200, Math.round(total * 0.3)),
      valid_until: new Date(Date.now() + 86_400_000).toISOString(),
      items: [
        { kind: "rental_day", label: "Day 1", date: "2030-01-01", category: "weekday", quantity: 1, unit_amount: (total - 100) / 2, amount: (total - 100) / 2 },
        { kind: "rental_day", label: "Day 2", date: "2030-01-02", category: "weekday", quantity: 1, unit_amount: (total - 100) / 2, amount: (total - 100) / 2 },
        { kind: "delivery", label: "Delivery", quantity: 1, unit_amount: 100, amount: 100 },
      ],
    };
  }

  function request(overrides: Record<string, unknown> = {}) {
    return {
      source: "web",
      vehicle_id: vehicleId,
      pickup_at: pickupAt.toISOString(),
      return_at: returnAt.toISOString(),
      pickup_mode: "delivery",
      return_mode: "shop",
      pickup_zone_id: zoneId,
      delivery_details: { hotel_name: "Test Stay", address: "Kudle Beach road", contact_phone: phone, slot: "09:00–11:00" },
      customer: { full_name: "Test Rider", phone, email: "rider@example.test" },
      quote: quote(1100),
      ...overrides,
    };
  }

  beforeAll(async () => {
    service = backend.service();
    anon = backend.anon();
    admin = await backend.signedIn(ADMIN);
    staff = await backend.signedIn(STAFF);
    staffId = (await staff.auth.getUser()).data.user!.id;

    const suffix = Math.random().toString(36).slice(2, 8);
    const category = await ok(service.from("vehicle_categories").select("id").limit(1).single());
    const vehicle = await ok(
      service.from("vehicles").insert({
        category_id: (category as { id: string }).id, name: `Test Scooter ${suffix}`, slug: `test-scooter-${suffix}`,
        brand: "Test", model: "T1", base_daily_rate: 500, security_deposit: 1000, is_published: false,
      }).select("id").single(),
    );
    vehicleId = (vehicle as { id: string }).id;
    const unit = await ok(
      service.from("fleet_units").insert({ vehicle_id: vehicleId, registration_number: `TEST-${suffix.toUpperCase()}` }).select("id").single(),
    );
    unitId = (unit as { id: string }).id;
    const zone = await ok(service.from("delivery_zones").select("id").eq("is_active", true).limit(1).single());
    zoneId = (zone as { id: string }).id;
  });

  it("refuses booking creation and private reads from anonymous visitors", async () => {
    await fails(anon.rpc("create_booking_request", { p: request() }));
    const { data } = await anon.from("bookings").select("id").limit(1);
    expect(data ?? []).toHaveLength(0);
    const { data: customers } = await anon.from("customers").select("id").limit(1);
    expect(customers ?? []).toHaveLength(0);
  });

  let bookingA: { id: string; reference: string };
  let bookingB: { id: string; reference: string };

  it("1–2: creates a booking request that admins can see, without reserving a vehicle", async () => {
    bookingA = (await ok(service.rpc("create_booking_request", { p: request() }))) as typeof bookingA;
    expect(bookingA.reference).toMatch(/^GK\d{4}-[A-Z0-9]{5}$/);

    const row = (await ok(admin.from("bookings").select("status, total_amount, unit_id").eq("id", bookingA.id).single())) as {
      status: string; total_amount: number; unit_id: string | null;
    };
    expect(row.status).toBe("new_request");
    expect(Number(row.total_amount)).toBe(1100);
    expect(row.unit_id).toBeNull();

    const ledger = (await ok(service.from("vehicle_availability").select("id").eq("booking_id", bookingA.id))) as unknown[];
    expect(ledger).toHaveLength(0);

    const notes = (await ok(admin.from("notifications").select("id").eq("booking_id", bookingA.id))) as unknown[];
    expect(notes.length).toBeGreaterThan(0);
  });

  it("3–4: staff cannot approve; admin can change the quote with a recorded reason", async () => {
    const msg = await fails(staff.rpc("approve_booking", { p_booking_id: bookingA.id }));
    expect(msg).toMatch(/FORBIDDEN|permission/i);

    await ok(admin.rpc("set_booking_quote", { p_booking_id: bookingA.id, p_quote: quote(1000), p_reason: "Loyal customer discount" }));
    const row = (await ok(admin.from("bookings").select("total_amount, quote_version").eq("id", bookingA.id).single())) as {
      total_amount: number; quote_version: number;
    };
    expect(Number(row.total_amount)).toBe(1000);
    expect(row.quote_version).toBeGreaterThan(1);
    const overrides = (await ok(admin.from("pricing_overrides").select("reason").eq("booking_id", bookingA.id))) as { reason: string }[];
    expect(overrides.map((o) => o.reason)).toContain("Loyal customer discount");
  });

  it("5–6: approval places a temporary hold and blocks an overlapping booking", async () => {
    const res = (await ok(admin.rpc("approve_booking", { p_booking_id: bookingA.id }))) as { unit_id: string; hold_expires_at: string };
    expect(res.unit_id).toBe(unitId);
    expect(new Date(res.hold_expires_at).getTime()).toBeGreaterThan(Date.now());

    const row = (await ok(admin.from("bookings").select("status").eq("id", bookingA.id).single())) as { status: string };
    expect(row.status).toBe("awaiting_payment");

    bookingB = (await ok(service.rpc("create_booking_request", { p: request({ customer: { full_name: "Second Rider", phone: `8${phone.slice(1)}` } }) }))) as typeof bookingB;
    const msg = await fails(admin.rpc("approve_booking", { p_booking_id: bookingB.id }));
    expect(msg).toMatch(/VEHICLE_UNAVAILABLE/);

    // Even forcing the specific unit is refused by the exclusion constraint.
    const forced = await fails(admin.rpc("approve_booking", { p_booking_id: bookingB.id, p_unit_id: unitId }));
    expect(forced).toMatch(/VEHICLE_UNAVAILABLE/);
  });

  let paymentId: string;

  it("7–9: a UPI advance needs a UTR, stays pending until verified, then confirms the booking", async () => {
    const noRef = await fails(staff.rpc("record_payment", { p: { booking_id: bookingA.id, kind: "advance", amount: 300, method: "upi" } }));
    expect(noRef).toMatch(/TRANSACTION_REF_REQUIRED/);

    const utr = `UTR${Date.now()}`;
    paymentId = (await ok(staff.rpc("record_payment", {
      p: { booking_id: bookingA.id, kind: "advance", amount: 300, method: "upi", transaction_ref: utr },
    }))) as string;

    const dup = await fails(staff.rpc("record_payment", {
      p: { booking_id: bookingA.id, kind: "advance", amount: 300, method: "upi", transaction_ref: utr },
    }));
    expect(dup).toMatch(/DUPLICATE_TRANSACTION/);

    // Recorded but unverified money does not confirm anything.
    let row = (await ok(admin.from("bookings").select("status, amount_paid").eq("id", bookingA.id).single())) as { status: string; amount_paid: number; payment_status?: string };
    expect(row.status).toBe("awaiting_payment");
    expect(Number(row.amount_paid)).toBe(0);
    expect(await fails(admin.rpc("confirm_booking", { p_booking_id: bookingA.id }))).toMatch(/ADVANCE_NOT_PAID/);

    // Staff without payments.verify cannot verify.
    expect(await fails(staff.rpc("verify_payment", { p_payment_id: paymentId, p_approve: true }))).toMatch(/FORBIDDEN/);

    await ok(admin.rpc("verify_payment", { p_payment_id: paymentId, p_approve: true }));
    row = (await ok(admin.from("bookings").select("status, amount_paid, payment_status").eq("id", bookingA.id).single())) as {
      status: string; amount_paid: number; payment_status?: string;
    };
    expect(row.status).toBe("confirmed");
    expect(Number(row.amount_paid)).toBe(300);
    expect(row.payment_status).toBe("advance_paid");

    const ledger = (await ok(service.from("vehicle_availability").select("kind, expires_at").eq("booking_id", bookingA.id).eq("active", true))) as {
      kind: string; expires_at: string | null;
    }[];
    expect(ledger).toEqual([{ kind: "reservation", expires_at: null }]);
  });

  it("10: the customer can track the confirmed booking with reference + phone only", async () => {
    const found = (await ok(service.rpc("lookup_booking", { p_reference: bookingA.reference, p_phone: phone }))) as { status: string } | null;
    expect(found?.status).toBe("confirmed");
    const wrong = await service.rpc("lookup_booking", { p_reference: bookingA.reference, p_phone: "9999999999" });
    expect(wrong.data).toBeNull();
    // The lookup function is not callable from the browser directly.
    await fails(anon.rpc("lookup_booking", { p_reference: bookingA.reference, p_phone: phone }));
  });

  it("10b: a confirmed booking has a rental pass; unconfirmed ones don't, and only staff can resolve it", async () => {
    const found = (await ok(service.rpc("lookup_booking", { p_reference: bookingA.reference, p_phone: phone }))) as { pass_token: string | null };
    expect(found.pass_token).toMatch(/^[a-f0-9]{64}$/);
    const pending = (await ok(service.rpc("lookup_booking", { p_reference: bookingB.reference, p_phone: `8${phone.slice(1)}` }))) as {
      pass_token: string | null;
    };
    expect(pending.pass_token).toBeNull();

    const byToken = (await ok(staff.from("bookings").select("id").eq("pass_token", found.pass_token!).single())) as { id: string };
    expect(byToken.id).toBe(bookingA.id);
    const { data: anonRows } = await anon.from("bookings").select("id").eq("pass_token", found.pass_token!);
    expect(anonRows ?? []).toHaveLength(0);
  });

  it("11: delivery is scheduled and staff with deliveries.manage can progress it", async () => {
    const task = (await ok(staff.from("delivery_tasks").select("id, status").eq("booking_id", bookingA.id).eq("kind", "delivery").single())) as {
      id: string; status: string;
    };
    expect(task.status).toBe("not_assigned");
    await ok(staff.from("delivery_tasks").update({ assigned_to: staffId, status: "assigned" }).eq("id", task.id).select("id").single());
    await ok(staff.from("delivery_tasks").update({ status: "out_for_delivery" }).eq("id", task.id).select("id").single());
    const row = (await ok(admin.from("bookings").select("delivery_status").eq("id", bookingA.id).single())) as { delivery_status: string };
    expect(row.delivery_status).toBe("out_for_delivery");
  });

  it("12–13: handover requires ID, licence and agreement checks, then the rental is active", async () => {
    await ok(staff.rpc("record_deposit", { p_booking_id: bookingA.id, p_action: "collect", p: { amount: 1000, method: "cash" } }));

    const incomplete = await fails(staff.rpc("start_rental", { p_booking_id: bookingA.id, p: { id_verified: true, licence_verified: false, agreement_accepted: true } }));
    expect(incomplete).toMatch(/HANDOVER_CHECKS_INCOMPLETE/);

    await ok(staff.rpc("start_rental", {
      p_booking_id: bookingA.id,
      p: { id_verified: true, licence_verified: true, agreement_accepted: true, id_document_type: "Aadhaar", licence_number: "KA30 2020 000123", fuel_level: "half", odometer_km: 100, helmets_count: 2 },
    }));
    const row = (await ok(admin.from("bookings").select("status, delivery_status").eq("id", bookingA.id).single())) as { status: string; delivery_status: string };
    expect(row.status).toBe("active");
    expect(row.delivery_status).toBe("delivered");
    const unit = (await ok(service.from("fleet_units").select("status").eq("id", unitId).single())) as { status: string };
    expect(unit.status).toBe("rented");
  });

  it("14–15: a late return adds the late fee and extra charges; the deposit deduction settles them", async () => {
    const lateBy = 3 * 3_600_000; // 3 h late, grace is 60 min → 3 billable hours
    const result = (await ok(staff.rpc("complete_return", {
      p_booking_id: bookingA.id,
      p: {
        returned_at: new Date(returnAt.getTime() + lateBy).toISOString(),
        fuel_level: "quarter", odometer_km: 180, helmets_returned: 2,
        extra_charges: 100, extra_charges_note: "Fuel top-up", deposit_deduction: 325,
        checklist: { body: true, tyres: true, lights: true },
      },
    }))) as { late_minutes: number; late_fee: number; added: number };
    expect(result.late_minutes).toBe(180);
    expect(Number(result.late_fee)).toBe(225); // 3 h × ₹75 (seeded setting)
    expect(Number(result.added)).toBe(325);

    const row = (await ok(admin.from("bookings").select("status, total_amount, amount_paid").eq("id", bookingA.id).single())) as {
      status: string; total_amount: number; amount_paid: number;
    };
    expect(row.status).toBe("returned");
    expect(Number(row.total_amount)).toBe(1325);
    expect(Number(row.amount_paid)).toBe(625); // 300 advance + 325 settled from deposit

    const settlement = (await ok(admin.from("payments").select("amount, verification_status").eq("booking_id", bookingA.id).eq("from_deposit", true))) as {
      amount: number; verification_status: string;
    }[];
    expect(settlement).toHaveLength(1);
    expect(Number(settlement[0].amount)).toBe(325);

    const unit = (await ok(service.from("fleet_units").select("status").eq("id", unitId).single())) as { status: string };
    expect(unit.status).toBe("available");
  });

  it("16–17: completion is blocked until the balance and deposit refund are settled", async () => {
    expect(await fails(admin.rpc("complete_booking", { p_booking_id: bookingA.id }))).toMatch(/BALANCE_OUTSTANDING/);

    await ok(staff.rpc("record_payment", { p: { booking_id: bookingA.id, kind: "balance", amount: 700, method: "cash" } }).then(async (r) => {
      if (r.error) return r;
      return admin.rpc("verify_payment", { p_payment_id: r.data as string, p_approve: true });
    }));
    expect(await fails(admin.rpc("complete_booking", { p_booking_id: bookingA.id }))).toMatch(/DEPOSIT_UNSETTLED/);

    // Refund more than collected − deducted is refused.
    expect(await fails(admin.rpc("record_deposit", { p_booking_id: bookingA.id, p_action: "refund", p: { amount: 700, method: "upi" } }))).toMatch(/INVALID_AMOUNT/);
    await ok(admin.rpc("record_deposit", { p_booking_id: bookingA.id, p_action: "refund", p: { amount: 675, method: "upi", transaction_ref: `RF${Date.now()}` } }));

    await ok(admin.rpc("complete_booking", { p_booking_id: bookingA.id }));
    const row = (await ok(admin.from("bookings").select("status, payment_status").eq("id", bookingA.id).single())) as { status: string; payment_status: string };
    expect(row.status).toBe("completed");
    expect(row.payment_status).toBe("fully_paid");
    const ledger = (await ok(service.from("vehicle_availability").select("id").eq("booking_id", bookingA.id).eq("active", true))) as unknown[];
    expect(ledger).toHaveLength(0);
  });

  it("18: the full status history remains accessible", async () => {
    const history = (await ok(admin.from("booking_status_history").select("to_status").eq("booking_id", bookingA.id).order("created_at"))) as {
      to_status: string;
    }[];
    const statuses = history.map((h) => h.to_status);
    for (const s of ["new_request", "awaiting_payment", "confirmed", "handed_over", "active", "returned", "completed"]) {
      expect(statuses).toContain(s);
    }
    const tracked = (await ok(service.rpc("lookup_booking", { p_reference: bookingA.reference, p_phone: phone }))) as { status: string; history: unknown[] };
    expect(tracked.status).toBe("completed");
    expect(tracked.history.length).toBeGreaterThanOrEqual(statuses.length - 1);
  });

  it("frees the vehicle once the first rental is done, and expires lapsed holds", async () => {
    // Booking B overlaps A's dates; A has been returned so B can now be approved.
    await ok(admin.rpc("approve_booking", { p_booking_id: bookingB.id }));
    await ok(service.from("vehicle_availability").update({ expires_at: new Date(Date.now() - 60_000).toISOString() }).eq("booking_id", bookingB.id).eq("active", true));
    const released = (await ok(service.rpc("release_expired_holds"))) as number;
    expect(released).toBeGreaterThanOrEqual(1);
    const row = (await ok(admin.from("bookings").select("status").eq("id", bookingB.id).single())) as { status: string };
    expect(["expired", "pending_confirmation"]).toContain(row.status);
  });

  it("keeps pricing and settings admin-only at the database level", async () => {
    const { data } = await staff.from("pricing_rules").update({ notes: "staff edit" }).neq("id", "00000000-0000-0000-0000-000000000000").select("id");
    expect(data ?? []).toHaveLength(0);
    const { data: s } = await staff.from("business_settings").update({ business_name: "Hacked" }).eq("id", 1).select("id");
    expect(s ?? []).toHaveLength(0);
    // Staff cannot promote themselves.
    await staff.from("profiles").update({ role: "super_admin" }).eq("id", staffId);
    const me = (await ok(service.from("profiles").select("role").eq("id", staffId).single())) as { role: string };
    expect(me.role).toBe("staff");
  });
}
