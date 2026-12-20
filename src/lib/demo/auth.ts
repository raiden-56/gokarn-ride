// DEMO MODE ONLY: password accounts stored in the in-memory database
// (auth.users), with sessions in a signed, httpOnly cookie.
import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { getBaseDb, getDemoDb } from "./db";

const dbOf = (bootstrap?: boolean) => (bootstrap ? getBaseDb() : getDemoDb());

export const DEMO_SESSION_COOKIE = "gr_demo_session";
const SESSION_DAYS = 7;

export { GUEST_USER_ID } from "./accounts";

function secret(): string {
  return process.env.DEMO_SESSION_SECRET || "gokarna-ride-public-demo-session-key";
}

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  return `scrypt$${salt}$${scryptSync(password, salt, 32).toString("hex")}`;
}

function verifyPassword(password: string, stored: string | null): boolean {
  const [, salt, hash] = (stored ?? "").split("$");
  if (!salt || !hash) return false;
  const a = Buffer.from(hash, "hex");
  const b = scryptSync(password, salt, 32);
  return a.length === b.length && timingSafeEqual(a, b);
}

export interface DemoSession {
  sub: string;
  email: string | null;
  exp: number;
}

const sign = (body: string) => createHmac("sha256", secret()).update(body).digest("base64url");

export function encodeSession(sub: string, email: string | null): { value: string; maxAge: number } {
  const maxAge = SESSION_DAYS * 86_400;
  const body = Buffer.from(JSON.stringify({ sub, email, exp: Date.now() + maxAge * 1000 } satisfies DemoSession)).toString("base64url");
  return { value: `${body}.${sign(body)}`, maxAge };
}

export function decodeSession(value: string | undefined | null): DemoSession | null {
  if (!value) return null;
  const [body, sig] = value.split(".");
  if (!body || !sig) return null;
  const expected = sign(body);
  if (expected.length !== sig.length || !timingSafeEqual(Buffer.from(expected), Buffer.from(sig))) return null;
  try {
    const s = JSON.parse(Buffer.from(body, "base64url").toString()) as DemoSession;
    return s.exp > Date.now() ? s : null;
  } catch {
    return null;
  }
}

/** Signed short-lived token for private demo files (stand-in for Supabase signed URLs). */
export function signFileToken(path: string, seconds: number): string {
  const exp = Date.now() + seconds * 1000;
  return `${exp}.${sign(`${path}:${exp}`)}`;
}
export function verifyFileToken(path: string, token: string | null): boolean {
  const [exp, sig] = (token ?? "").split(".");
  if (!exp || !sig || Number(exp) < Date.now()) return false;
  const expected = sign(`${path}:${exp}`);
  return expected.length === sig.length && timingSafeEqual(Buffer.from(expected), Buffer.from(sig));
}

// ---------------------------------------------------------------------
// auth.users access (runs as the database owner, like Supabase Auth)
// ---------------------------------------------------------------------
export interface DemoAuthUser {
  id: string;
  email: string | null;
  phone: string | null;
  app_metadata: Record<string, unknown>;
  user_metadata: Record<string, unknown>;
  banned_until: string | null;
  last_sign_in_at: string | null;
  created_at: string;
}

const USER_COLS = `id, email, phone, raw_app_meta_data as app_metadata, raw_user_meta_data as user_metadata,
  banned_until::text, last_sign_in_at::text, created_at::text`;

export async function findUser(by: { id?: string; email?: string }, bootstrap?: boolean): Promise<(DemoAuthUser & { encrypted_password: string | null }) | null> {
  const db = await dbOf(bootstrap);
  const r = by.id
    ? await db.query<DemoAuthUser & { encrypted_password: string | null }>(`select ${USER_COLS}, encrypted_password from auth.users where id = $1::uuid`, [by.id])
    : await db.query<DemoAuthUser & { encrypted_password: string | null }>(`select ${USER_COLS}, encrypted_password from auth.users where lower(email) = lower($1)`, [by.email ?? ""]);
  return r.rows[0] ?? null;
}

export async function checkPassword(email: string, password: string): Promise<{ user: DemoAuthUser | null; error: string | null }> {
  const u = await findUser({ email });
  if (!u || !verifyPassword(password, u.encrypted_password)) return { user: null, error: "Invalid login credentials" };
  if (u.banned_until && new Date(u.banned_until).getTime() > Date.now()) return { user: null, error: "User is banned" };
  const db = await getDemoDb();
  await db.query("update auth.users set last_sign_in_at = now() where id = $1::uuid", [u.id]);
  const { encrypted_password: _omit, ...user } = u;
  void _omit;
  return { user, error: null };
}

export async function createUser(
  input: {
    id?: string;
    email: string;
    password: string;
    user_metadata?: Record<string, unknown>;
    app_metadata?: Record<string, unknown>;
  },
  bootstrap?: boolean,
): Promise<{ user: DemoAuthUser | null; error: string | null }> {
  if (await findUser({ email: input.email }, bootstrap)) return { user: null, error: "A user with this email address has already been registered" };
  const db = await dbOf(bootstrap);
  await db.query(
    `insert into auth.users (id, email, encrypted_password, raw_user_meta_data, raw_app_meta_data)
     values (coalesce($1::uuid, gen_random_uuid()), lower($2), $3, $4::jsonb, $5::jsonb)`,
    [input.id ?? null, input.email, hashPassword(input.password), JSON.stringify(input.user_metadata ?? {}), JSON.stringify(input.app_metadata ?? {})],
  );
  const u = await findUser({ email: input.email }, bootstrap);
  if (!u) return { user: null, error: "Could not create the user" };
  const { encrypted_password: _omit, ...user } = u;
  void _omit;
  return { user, error: null };
}

export async function updateUser(
  id: string,
  attrs: { password?: string; email?: string; ban_duration?: string; app_metadata?: Record<string, unknown>; user_metadata?: Record<string, unknown> },
): Promise<{ user: DemoAuthUser | null; error: string | null }> {
  const db = await getDemoDb();
  if (attrs.password) await db.query("update auth.users set encrypted_password = $2, updated_at = now() where id = $1::uuid", [id, hashPassword(attrs.password)]);
  if (attrs.email) await db.query("update auth.users set email = lower($2), updated_at = now() where id = $1::uuid", [id, attrs.email]);
  if (attrs.app_metadata) await db.query("update auth.users set raw_app_meta_data = $2::jsonb where id = $1::uuid", [id, JSON.stringify(attrs.app_metadata)]);
  if (attrs.user_metadata) await db.query("update auth.users set raw_user_meta_data = $2::jsonb where id = $1::uuid", [id, JSON.stringify(attrs.user_metadata)]);
  if (attrs.ban_duration) {
    const until = attrs.ban_duration === "none" ? null : new Date(Date.now() + 100 * 365 * 86_400_000).toISOString();
    await db.query("update auth.users set banned_until = $2::timestamptz where id = $1::uuid", [id, until]);
  }
  const u = await findUser({ id });
  if (!u) return { user: null, error: "User not found" };
  const { encrypted_password: _omit, ...user } = u;
  void _omit;
  return { user, error: null };
}
