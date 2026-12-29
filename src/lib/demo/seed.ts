// DEMO MODE ONLY: demo accounts and bookings in every stage of the
// lifecycle, created through the same database functions the app uses
// (create_booking_request, approve_booking, record_payment, verify_payment,
// record_deposit, start_rental, complete_return, complete_booking, ...).
// Dates are relative to "now", so the demo always looks current.
// Ids, references and pass codes are the same on every server (see
// sql/90_demo_patch.sql), because a hosted demo can run on several.
// No reviews are seeded: the site only shows genuine customer reviews.
import { createUser } from "./auth";
import { buildDemoClient } from "./client-core";
import { getBaseDb } from "./db";
import { DEMO_ACCOUNTS, DEMO_PASS_BOOKING } from "./accounts";

const DAY = 86_400_000;
const IST = 5.5 * 3_600_000;

/** dayOffset days from today (IST), at hh:mm IST. */
function istAt(dayOffset: number, hh: number, mm = 0): Date {
  const nowIst = new Date(Date.now() + IST);
  const d = Date.UTC(nowIst.getUTCFullYear(), nowIst.getUTCMonth(), nowIst.getUTCDate() + dayOffset, hh, mm);
  return new Date(d - IST);
}

/** The next half hour at least `hours` from now. */
function soon(hours: number): Date {
  const t = Date.now() + hours * 3_600_000;
  return new Date(Math.ceil(t / 1_800_000) * 1_800_000);
}

type Step = "approve" | "pay_pending" | "confirm" | "handover" | "return" | "complete" | "cancel" | "reject";

interface Spec {
  /** Fixed booking reference. Real references never use the letter O, so they can't clash. */
  ref: string;
  name: string;
  phone: string;
  email?: string;
  vehicle: number;
  pickup: Date;
  ret: Date;
  delivery?: { hotel: string; address: string };
  account?: boolean;
  steps: Step[];
  note?: string;
}

async function must<T>(p: PromiseLike<{ data: T; error: { message: string } | null }>, what: string): Promise<T> {
  const { data, error } = await p;
  if (error) throw new Error(`Demo seed (${what}): ${error.message}`);
  return data;
}

export async function seedDemoData() {
  const db = await getBaseDb();
  await db.query("select set_config('app.demo_seeding', 'on', false)");
  const { owner, staff, customer, guest } = DEMO_ACCOUNTS;

  // ------------------------------------------------------------ accounts
  for (const a of [owner, staff, customer]) {
    const res = await createUser(
      {
        id: a.id,
        email: a.email,
        password: a.password,
        app_metadata: a.role === "customer" ? {} : { role: a.role },
        user_metadata: { full_name: a.name, phone: a.role === "customer" ? "919876500001" : null },
      },
      true,
    );
    if (res.error) throw new Error(`Demo seed (account ${a.email}): ${res.error}`);
  }
  // The guest has no password: it is only reachable through "Continue as guest".
  await db.query(
    `insert into auth.users (id, email, encrypted_password, raw_app_meta_data, raw_user_meta_data)
     values ($1::uuid, $2, null, '{"role":"super_admin"}', jsonb_build_object('full_name', $3::text))`,
    [guest.id, guest.email, guest.name],
  );
  await db.query("update public.profiles set must_change_password = false, is_dev_seed = false where id = any($1::uuid[])", [
    `{${[owner.id, staff.id, customer.id, guest.id].join(",")}}`,
  ]);
  await db.query(
    `insert into public.user_permissions (user_id, permission) select $1::uuid, unnest($2::text[])`,
    [staff.id, "{payments.record,bookings.view_all,deliveries.manage}"],
  );

  const svc = buildDemoClient({ role: "service_role", bootstrap: true });
  const asOwner = buildDemoClient({ role: "authenticated", userId: owner.id, email: owner.email, bootstrap: true });
  const asStaff = buildDemoClient({ role: "authenticated", userId: staff.id, email: staff.email, bootstrap: true });

  // ------------------------------------------------------------ catalogue
  const vehicles = (
    await db.query<{ id: string; base_daily_rate: string; security_deposit: string; name: string }>(
      "select id, base_daily_rate, security_deposit, name from public.vehicles where is_published and archived_at is null order by display_order, name",
    )
  ).rows;
  const zone = (await db.query<{ id: string; delivery_fee: string }>("select id, delivery_fee from public.delivery_zones where is_active order by delivery_fee, name limit 1")).rows[0];
  const s = (await db.query<{ advance_percent: string; advance_min_amount: string }>("select advance_percent, advance_min_amount from public.business_settings where id = 1")).rows[0];
  if (!vehicles.length) return;

  const quoteFor = (spec: Spec) => {
    const v = vehicles[spec.vehicle % vehicles.length];
    const days = Math.max(1, Math.ceil((spec.ret.getTime() - spec.pickup.getTime()) / DAY));
    const rate = Number(v.base_daily_rate);
    const deliveryFee = spec.delivery && zone ? Number(zone.delivery_fee) : 0;
    const rental = rate * days;
    const total = rental + deliveryFee;
    const advance = Math.min(total, Math.max(Number(s.advance_min_amount), Math.round((total * Number(s.advance_percent)) / 100)));
    const items = Array.from({ length: days }, (_, i) => {
      const date = new Date(spec.pickup.getTime() + i * DAY + IST).toISOString().slice(0, 10);
      return { kind: "rental_day", label: `Day ${i + 1}`, date, category: "weekday", quantity: 1, unit_amount: rate, amount: rate };
    });
    if (deliveryFee) items.push({ kind: "delivery", label: "Hotel delivery", date: "", category: "", quantity: 1, unit_amount: deliveryFee, amount: deliveryFee });
    return {
      vehicle: v,
      quote: {
        chargeable_days: days,
        rental_amount: rental,
        delivery_amount: deliveryFee,
        extras_amount: 0,
        discount_amount: 0,
        adjustment_amount: 0,
        total_amount: total,
        deposit_amount: Number(v.security_deposit),
        advance_required: advance,
        valid_until: new Date(Date.now() + DAY).toISOString(),
        items,
      },
    };
  };

  // ------------------------------------------------------------ bookings
  const later = soon(2);
  const specs: Spec[] = [
    // Finished rentals come first: recording a return marks the scooter as available,
    // which must not happen after someone else has taken it out.
    { ref: "GK2612-DEMO9", name: "Vikram Shetty", phone: "9876500009", vehicle: 2, pickup: istAt(-10, 9), ret: istAt(-7, 9), steps: ["approve", "confirm", "handover", "return", "complete"] },
    { ref: "GK2612-DEMOA", name: "Aarav Sharma", phone: "9876500001", email: customer.email, account: true, vehicle: 0, pickup: istAt(-20, 9), ret: istAt(-18, 9), steps: ["approve", "confirm", "handover", "return", "complete"] },
    { ref: "GK2612-DEMOB", name: "Neha Gupta", phone: "9876500010", vehicle: 4, pickup: istAt(-15, 8), ret: istAt(-12, 8), delivery: { hotel: "Paradise Beach Huts", address: "Paradise Beach trail, Gokarna" }, steps: ["approve", "confirm", "handover", "return", "complete"] },
    { ref: DEMO_PASS_BOOKING.reference, name: "Aarav Sharma", phone: "9876500001", email: customer.email, account: true, vehicle: 0, pickup: later, ret: new Date(later.getTime() + 2 * DAY), steps: ["approve", "confirm"] },
    { ref: "GK2612-DEMO2", name: "Priya Nair", phone: "9876500002", vehicle: 0, pickup: istAt(2, 9), ret: istAt(4, 9), steps: [] },
    { ref: "GK2612-DEMO3", name: "Rohan Mehta", phone: "9876500003", vehicle: 1, pickup: istAt(5, 10), ret: istAt(8, 10), delivery: { hotel: "Namaste Cafe stay", address: "Om Beach Road, Gokarna" }, steps: [] },
    { ref: "GK2612-DEMO4", name: "Ananya Iyer", phone: "9876500004", vehicle: 2, pickup: istAt(3, 9), ret: istAt(5, 9), steps: ["approve"] },
    { ref: "GK2612-DEMO5", name: "Kabir Rao", phone: "9876500005", vehicle: 3, pickup: istAt(2, 8), ret: istAt(3, 8), steps: ["approve", "pay_pending"] },
    { ref: "GK2612-DEMO6", name: "Meera Kulkarni", phone: "9876500006", vehicle: 1, pickup: istAt(1, 9), ret: istAt(3, 9), delivery: { hotel: "Kudle Beach View Resort", address: "Kudle Beach, Gokarna" }, steps: ["approve", "confirm"] },
    { ref: "GK2612-DEMO7", name: "Daniel Fernandes", phone: "9876500007", vehicle: 4, pickup: istAt(-2, 9), ret: istAt(0, 18), steps: ["approve", "confirm", "handover"] },
    { ref: "GK2612-DEMO8", name: "Sara Thomas", phone: "9876500008", vehicle: 3, pickup: istAt(-3, 10), ret: new Date(Date.now() - 2 * 3_600_000), steps: ["approve", "confirm", "handover"] },
    { ref: "GK2612-DEMOC", name: "Arjun Desai", phone: "9876500011", vehicle: 1, pickup: istAt(6, 9), ret: istAt(7, 9), steps: ["approve", "cancel"], note: "Plans changed" },
    { ref: "GK2612-DEMOD", name: "Ishita Bose", phone: "9876500012", vehicle: 5, pickup: istAt(1, 7), ret: istAt(2, 7), steps: ["reject"], note: "Requested time is before opening hours" },
  ];

  let utr = 400_318_226_507;
  for (const spec of specs) {
    const { vehicle, quote } = quoteFor(spec);
    await db.query("select set_config('app.demo_reference', $1, false)", [spec.ref]);
    const booking = (await must(
      svc.rpc("create_booking_request", {
        p: {
          source: "web",
          vehicle_id: vehicle.id,
          pickup_at: spec.pickup.toISOString(),
          return_at: spec.ret.toISOString(),
          pickup_mode: spec.delivery ? "delivery" : "shop",
          return_mode: "shop",
          pickup_zone_id: spec.delivery ? zone?.id : null,
          delivery_details: spec.delivery ? { hotel_name: spec.delivery.hotel, address: spec.delivery.address, contact_phone: spec.phone, slot: "08:00–10:00" } : null,
          customer: { full_name: spec.name, phone: spec.phone, email: spec.email ?? null, profile_id: spec.account ? customer.id : null },
          quote,
        },
      }),
      `request for ${spec.name}`,
    )) as { id: string };
    const id = booking.id;
    const deposit = quote.deposit_amount;

    for (const step of spec.steps) {
      if (step === "approve") await must(asOwner.rpc("approve_booking", { p_booking_id: id }), "approve");
      if (step === "reject") await must(asOwner.rpc("cancel_booking", { p_booking_id: id, p_status: "rejected", p_reason: spec.note ?? "Not available" }), "reject");
      if (step === "cancel") await must(asOwner.rpc("cancel_booking", { p_booking_id: id, p_status: "cancelled", p_reason: spec.note ?? "Cancelled by customer" }), "cancel");
      if (step === "pay_pending" || step === "confirm") {
        const paymentId = (await must(
          asStaff.rpc("record_payment", { p: { booking_id: id, kind: "advance", amount: quote.advance_required, method: "upi", transaction_ref: String(utr++) } }),
          "record advance",
        )) as string;
        if (step === "confirm") await must(asOwner.rpc("verify_payment", { p_payment_id: paymentId, p_approve: true }), "verify advance");
      }
      if (step === "handover") {
        await must(asStaff.rpc("record_deposit", { p_booking_id: id, p_action: "collect", p: { amount: deposit, method: "cash" } }), "collect deposit");
        const balance = quote.total_amount - quote.advance_required;
        if (balance > 0) {
          const pid = (await must(asStaff.rpc("record_payment", { p: { booking_id: id, kind: "balance", amount: balance, method: "cash" } }), "record balance")) as string;
          await must(asOwner.rpc("verify_payment", { p_payment_id: pid, p_approve: true }), "verify balance");
        }
        await must(
          asStaff.rpc("start_rental", {
            p_booking_id: id,
            p: { id_verified: true, licence_verified: true, agreement_accepted: true, id_document_type: "Aadhaar", licence_number: "KA30 2019 0004521", fuel_level: "half", odometer_km: 4200, helmets_count: 2 },
          }),
          "handover",
        );
      }
      if (step === "return") {
        await must(
          asStaff.rpc("complete_return", {
            p_booking_id: id,
            p: { returned_at: spec.ret.toISOString(), fuel_level: "half", odometer_km: 4380, helmets_returned: 2, extra_charges: 0, deposit_deduction: 0, checklist: { body: true, tyres: true, lights: true } },
          }),
          "return",
        );
        await must(asOwner.rpc("record_deposit", { p_booking_id: id, p_action: "refund", p: { amount: deposit, method: "upi", transaction_ref: `RF${utr++}` } }), "refund deposit");
      }
      if (step === "complete") await must(asOwner.rpc("complete_booking", { p_booking_id: id }), "complete");
    }

    // Past rentals: move the paperwork timestamps to when it would have happened.
    if (spec.pickup.getTime() < Date.now()) await backdate(id);
  }

  // A couple of open enquiries for the admin inbox.
  await must(
    svc.from("enquiries").insert([
      { type: "general", name: "Lena Fischer", phone: "919876500021", email: "lena@example.com", subject: "Two scooters for a week?", message: "We are two friends arriving on 3 January. Can we rent two automatic scooters for 7 days and get them delivered to Kudle Beach?" },
      { type: "general", name: "Siddharth Rao", phone: "919876500022", subject: "Helmet sizes", message: "Do you have an extra small helmet for a child pillion?" },
    ]),
    "enquiries",
  );
  await db.query("select set_config('app.demo_seeding', 'off', false)");
}

/** Sets created/approval/payment/handover/return times of a past booking relative to its rental period. */
async function backdate(bookingId: string) {
  const db = await getBaseDb();
  await db.query(
    `with b as (select id, pickup_at, return_at, pickup_at - interval '2 days' as made from public.bookings where id = $1::uuid)
     update public.bookings x set
       created_at = b.made,
       approved_at = case when x.approved_at is not null then b.made + interval '1 hour' end,
       confirmed_at = case when x.confirmed_at is not null then b.made + interval '3 hours' end,
       handed_over_at = case when x.handed_over_at is not null then b.pickup_at end,
       returned_at = case when x.returned_at is not null then b.return_at end,
       completed_at = case when x.completed_at is not null then b.return_at + interval '1 hour' end
     from b where x.id = b.id`,
    [bookingId],
  );
  await db.query(
    `update public.payments p set
       paid_at = case when p.kind = 'advance' then b.created_at + interval '2 hours' else b.pickup_at end,
       verified_at = case when p.verified_at is not null then (case when p.kind = 'advance' then b.created_at + interval '3 hours' else b.pickup_at end) end,
       created_at = case when p.kind = 'advance' then b.created_at + interval '2 hours' else b.pickup_at end
     from public.bookings b where b.id = p.booking_id and b.id = $1::uuid`,
    [bookingId],
  );
  await db.query(
    `update public.booking_status_history h set created_at = case h.to_status
       when 'new_request' then b.created_at when 'pending_confirmation' then b.created_at
       when 'awaiting_payment' then b.created_at + interval '1 hour'
       when 'confirmed' then b.created_at + interval '3 hours'
       when 'handed_over' then b.pickup_at when 'active' then b.pickup_at
       when 'returned' then b.return_at when 'completed' then b.return_at + interval '1 hour'
       else h.created_at end
     from public.bookings b where b.id = h.booking_id and b.id = $1::uuid`,
    [bookingId],
  );
  await db.query(`update public.rental_handover r set handed_over_at = b.pickup_at, created_at = b.pickup_at from public.bookings b where b.id = r.booking_id and b.id = $1::uuid`, [bookingId]);
  await db.query(`update public.rental_returns r set returned_at = b.return_at, created_at = b.return_at from public.bookings b where b.id = r.booking_id and b.id = $1::uuid`, [bookingId]);
  await db.query(
    `update public.security_deposits d set collected_at = case when d.collected_at is not null then b.pickup_at end,
       refunded_at = case when d.refunded_at is not null then b.return_at + interval '1 hour' end
     from public.bookings b where b.id = d.booking_id and b.id = $1::uuid`,
    [bookingId],
  );
  await db.query(`update public.refunds r set processed_at = b.return_at + interval '1 hour', created_at = b.return_at + interval '1 hour' from public.bookings b where b.id = r.booking_id and b.id = $1::uuid and r.processed_at is not null`, [bookingId]);
  await db.query(`update public.notifications n set read_at = now() from public.bookings b where b.id = n.booking_id and b.id = $1::uuid`, [bookingId]);
}
