// DEMO MODE ONLY: an in-process Postgres (PGlite) that runs the real schema,
// RLS policies and booking functions from supabase/migrations, filled with
// demo data. Used when the app is deployed without a Supabase project.
// Data lives in memory: it is rebuilt from scratch whenever a server starts.
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { PGlite, type Transaction } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";

export type DemoRole = "anon" | "authenticated" | "service_role";

export interface DemoActor {
  role: DemoRole;
  userId?: string | null;
  email?: string | null;
  /** Guest preview: every statement runs in a read-only transaction. */
  readOnly?: boolean;
  /** Seeder only: act on the database before demo data exists. */
  bootstrap?: boolean;
}

const root = () => process.cwd();

async function sqlFiles(): Promise<{ name: string; sql: string }[]> {
  const demoDir = path.join(root(), "src/lib/demo/sql");
  const migDir = path.join(root(), "supabase/migrations");
  const read = async (dir: string, name: string) => ({ name, sql: await readFile(path.join(dir, name), "utf8") });
  const migrations = (await readdir(migDir)).filter((f) => f.endsWith(".sql")).sort();
  return [
    await read(demoDir, "00_supabase_shim.sql"),
    ...(await Promise.all(migrations.map((m) => read(migDir, m)))),
    await read(path.join(root(), "supabase"), "seed.sql"),
    await read(demoDir, "90_demo_patch.sql"),
  ];
}

const RESET_HOURS = Number(process.env.DEMO_RESET_HOURS) || 24;

const g = globalThis as unknown as { __demo?: { base: Promise<PGlite>; ready: Promise<PGlite>; at: number } };

/** Schema, policies, functions and catalogue data (supabase/seed.sql). */
async function bootBase(): Promise<PGlite> {
  const db = await PGlite.create({ extensions: { btree_gist, pgcrypto } });
  await db.exec("set time zone 'UTC'");
  for (const f of await sqlFiles()) {
    try {
      await db.exec(f.sql);
    } catch (e) {
      throw new Error(`Demo database: ${f.name} failed: ${(e as Error).message}`);
    }
  }
  return db;
}

function start() {
  const started = Date.now();
  const base = bootBase();
  const ready = base.then(async (db) => {
    // Demo accounts and bookings are created through the app's own booking
    // functions, acting on the base database (see seed.ts).
    const { seedDemoData } = await import("./seed");
    await seedDemoData();
    console.log(`[demo] in-memory database ready in ${Date.now() - started} ms`);
    return db;
  });
  const state = { base, ready, at: started };
  ready.catch(() => {
    if (g.__demo === state) g.__demo = undefined;
  });
  g.__demo = state;
  return state;
}

function state() {
  const s = g.__demo;
  // Rebuild periodically so the public demo returns to a clean state.
  if (!s || Date.now() - s.at > RESET_HOURS * 3_600_000) return start();
  return s;
}

/** Fully seeded demo database. */
export function getDemoDb(): Promise<PGlite> {
  return state().ready;
}

/** Database before demo data is added; used only by the seeder itself. */
export function getBaseDb(): Promise<PGlite> {
  return (g.__demo ?? start()).base;
}

/** Runs fn in one transaction acting as the given API role, like a PostgREST request. */
export async function asActor<T>(actor: DemoActor, fn: (tx: Transaction) => Promise<T>): Promise<T> {
  const db = await (actor.bootstrap ? getBaseDb() : getDemoDb());
  return db.transaction(async (tx) => {
    if (actor.readOnly) await tx.exec("set transaction read only");
    const claims = JSON.stringify({ role: actor.role, sub: actor.userId ?? undefined, email: actor.email ?? undefined });
    await tx.query("select set_config('request.jwt.claims', $1, true)", [claims]);
    await tx.exec(`set local role ${actor.role}`);
    return fn(tx);
  });
}
