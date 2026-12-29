/**
 * The hosted demo can run on several servers, each with its own in-memory
 * database. A page served by one must keep working when the next request
 * reaches another, so the demo data must be the same on all of them.
 */
import { beforeAll, describe, expect, it, vi } from "vitest";
import { priceRequest } from "../src/features/booking/server";
import { quoteInputSchema } from "../src/features/booking/schemas";
import { DEMO_PASS_BOOKING } from "../src/lib/demo/accounts";
import { buildDemoClient } from "../src/lib/demo/client-core";
import { getDemoDb } from "../src/lib/demo/db";
import { dialDigits } from "../src/lib/format";

vi.mock("server-only", () => ({}));

type Server = object;
const slot = globalThis as unknown as { __demo?: Server };
const HOUR = 3_600_000;
const dayFromNow = (days: number) => new Date(Date.now() + 5.5 * HOUR + days * 24 * HOUR).toISOString().slice(0, 10);

/** Starts another copy of the demo, `hours` later than now. */
async function startServer(hours = 0): Promise<Server> {
  slot.__demo = undefined;
  if (hours) vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + hours * HOUR });
  await getDemoDb();
  vi.useRealTimers();
  return slot.__demo!;
}

/** The next requests reach this server. */
const route = (s: Server) => void (slot.__demo = s);

async function rows<T>(server: Server, sql: string): Promise<T[]> {
  route(server);
  return (await (await getDemoDb()).query<T>(sql)).rows;
}

describe("two demo servers", () => {
  let a: Server;
  let b: Server;
  beforeAll(async () => {
    a = await startServer();
    b = await startServer(7);
  });

  it("have the same ids in every table", async () => {
    const tables = await rows<{ name: string }>(
      a,
      `select c.table_name as name from information_schema.columns c join information_schema.tables t using (table_schema, table_name)
       where c.table_schema = 'public' and c.column_name = 'id' and c.data_type = 'uuid' and t.table_type = 'BASE TABLE' order by 1`,
    );
    const different: string[] = [];
    let compared = 0;
    for (const { name } of tables) {
      // One row per rental day, so an overdue rental has more of them later in the day.
      if (name === "booking_items") continue;
      const ids = async (s: Server) => (await rows<{ id: string }>(s, `select id::text from public."${name}" order by 1`)).map((r) => r.id);
      const [x, y] = [await ids(a), await ids(b)];
      compared += x.length;
      if (x.join() !== y.join()) different.push(name);
    }
    expect(different).toEqual([]);
    expect(compared).toBeGreaterThan(200);
  });

  it("have the same bookings, references and pass codes", async () => {
    const sql = "select id::text, reference, pass_token, status, customer_snapshot ->> 'full_name' as name from public.bookings order by reference";
    const onA = await rows<{ reference: string; pass_token: string }>(a, sql);
    expect(onA).toHaveLength(13);
    expect(await rows(b, sql)).toEqual(onA);
    expect(new Set(onA.map((r) => r.pass_token)).size).toBe(13);
    for (const r of onA) {
      expect(r.reference).toMatch(/^GK\d{4}-[A-Z0-9]{5}$/);
      expect(r.pass_token).toMatch(/^[0-9a-f]{64}$/);
    }
  });

  it("accept a delivery quote and extras chosen on the other one", async () => {
    const [vehicle] = await rows<{ id: string }>(a, "select id from public.vehicles where slug = 'suzuki-access-125'");
    const zones = await rows<{ id: string; delivery_fee: string; collection_fee: string }>(a, "select * from public.delivery_zones order by sort_order");
    const extras = await rows<{ id: string }>(a, "select id from public.rental_extras order by sort_order");
    expect(zones).toHaveLength(3);
    for (const zone of zones) {
      const input = quoteInputSchema.parse({
        vehicleId: vehicle.id,
        pickupDate: dayFromNow(20),
        pickupTime: "10:00",
        returnDate: dayFromNow(22),
        returnTime: "10:00",
        pickupMode: "delivery",
        returnMode: "delivery",
        pickupZoneId: zone.id,
        returnZoneId: zone.id,
        extras: [{ extraId: extras[0].id, quantity: 1 }],
      });
      route(a);
      const first = await priceRequest(input);
      route(b);
      const second = await priceRequest(input);
      if (!first.ok || !second.ok) throw new Error(`Quote refused: ${JSON.stringify([first, second])}`);
      expect(second.quote.total_amount).toBe(first.quote.total_amount);
      expect(second.quote.delivery_amount).toBe(Number(zone.delivery_fee) + Number(zone.collection_fee));
      expect(second.quote.extras_amount).toBe(100);
    }
  });

  it("both open the rental pass suggested on My Booking", async () => {
    for (const server of [a, b]) {
      route(server);
      const { data } = await buildDemoClient({ role: "service_role" }).rpc("lookup_booking", { p_reference: DEMO_PASS_BOOKING.reference, p_phone: DEMO_PASS_BOOKING.phone });
      expect(data).toMatchObject({ status: "confirmed", customer_name: "Aarav Sharma" });
      expect((data as { pass_token: string }).pass_token).toBeTruthy();
    }
  });

  it("still give new bookings random ids and references", async () => {
    const make = async (server: Server) => {
      route(server);
      const start = Date.now() + 40 * 24 * HOUR;
      const [v] = await rows<{ id: string }>(server, "select id from public.vehicles order by display_order limit 1");
      const { data, error } = await buildDemoClient({ role: "service_role" }).rpc("create_booking_request", {
        p: {
          source: "web",
          vehicle_id: v.id,
          pickup_at: new Date(start).toISOString(),
          return_at: new Date(start + 48 * HOUR).toISOString(),
          pickup_mode: "shop",
          return_mode: "shop",
          customer: { full_name: "Test Rider", phone: "9876599999" },
          quote: { chargeable_days: 2, rental_amount: 900, delivery_amount: 0, extras_amount: 0, discount_amount: 0, adjustment_amount: 0, total_amount: 900, deposit_amount: 1000, advance_required: 270, valid_until: new Date(start).toISOString(), items: [] },
        },
      });
      if (error) throw new Error(error.message);
      return data as { id: string; reference: string };
    };
    const [x, y] = [await make(a), await make(b)];
    expect(x.id).not.toBe(y.id);
    expect(x.reference).not.toBe(y.reference);
    expect(x.reference).not.toContain("DEMO");
  });

  it("count a scooter that is out on a rental as rented", async () => {
    for (const server of [a, b]) {
      const out = await rows<{ live_status: string }>(
        server,
        "select l.live_status from public.bookings k join public.fleet_unit_live_status l on l.unit_id = k.unit_id where k.status in ('handed_over', 'active')",
      );
      expect(out.map((r) => r.live_status)).toEqual(["rented", "rented"]);
    }
  });
});

describe("dialDigits", () => {
  it.each([
    ["98765 00003", "919876500003"],
    ["098765 00003", "919876500003"],
    ["+91 98765 00003", "919876500003"],
    ["919876500003", "919876500003"],
    ["+65 9123 4567", "6591234567"],
    ["12345", "12345"],
  ])("%s → %s", (typed, digits) => expect(dialDigits(typed)).toBe(digits));
});
