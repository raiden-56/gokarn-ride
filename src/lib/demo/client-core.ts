// DEMO MODE ONLY: an object with the parts of the supabase-js client this
// app uses (from, rpc, auth, storage), backed by the in-memory database.
// Framework-free so tests and the seeder can use it; see client.ts for Next.js.
import type { SupabaseClient } from "@supabase/supabase-js";
import { DemoQuery, DemoRpc } from "./postgrest";
import type { DemoActor } from "./db";
import { checkPassword, createUser, encodeSession, findUser, signFileToken, updateUser, type DemoAuthUser } from "./auth";

/** Where the demo session cookie is written (absent for service and public clients). */
export interface SessionStore {
  set(value: string, maxAge: number): Promise<void>;
  clear(): Promise<void>;
}

export const GUEST_READ_ONLY = "Guest preview is read-only. Sign in with a demo account to make changes.";

// Files uploaded during a demo session live in memory, like the data.
const files = ((globalThis as unknown as { __demoFiles?: Map<string, { body: Buffer; type: string }> }).__demoFiles ??= new Map());
export function demoFile(bucket: string, path: string) {
  return files.get(`${bucket}/${path}`) ?? null;
}

function sessionUser(u: DemoAuthUser) {
  return { ...u, aud: "authenticated", role: "authenticated" };
}

function storageApi(actor: DemoActor) {
  const denied = () => (actor.readOnly ? GUEST_READ_ONLY : actor.role === "anon" ? "Please sign in." : null);
  return {
    from(bucket: string) {
      return {
        async upload(path: string, file: Blob, opts?: { contentType?: string; upsert?: boolean }) {
          const why = denied();
          if (why) return { data: null, error: { message: why } };
          const key = `${bucket}/${path}`;
          if (files.has(key) && !opts?.upsert) return { data: null, error: { message: "The resource already exists" } };
          files.set(key, { body: Buffer.from(await file.arrayBuffer()), type: opts?.contentType || file.type || "application/octet-stream" });
          return { data: { path, fullPath: key, id: key }, error: null };
        },
        async remove(paths: string[]) {
          const why = denied();
          if (why) return { data: null, error: { message: why } };
          for (const p of paths) files.delete(`${bucket}/${p}`);
          return { data: paths.map((name) => ({ name })), error: null };
        },
        getPublicUrl(path: string) {
          return { data: { publicUrl: `/api/demo-files/${bucket}/${path}` } };
        },
        async createSignedUrl(path: string, seconds: number) {
          if (actor.role === "anon") return { data: null, error: { message: "Please sign in." } };
          return { data: { signedUrl: `/api/demo-files/${bucket}/${path}?token=${encodeURIComponent(signFileToken(`${bucket}/${path}`, seconds))}` }, error: null };
        },
      };
    },
  };
}

function authApi(actor: DemoActor, store?: SessionStore) {
  const setSession = async (u: DemoAuthUser) => {
    if (!store) return;
    const { value, maxAge } = encodeSession(u.id, u.email);
    await store.set(value, maxAge);
  };
  const session = (u: DemoAuthUser) => ({ access_token: "demo", token_type: "bearer", user: sessionUser(u) });
  return {
    async getClaims() {
      if (!actor.userId) return { data: null, error: null };
      return { data: { claims: { sub: actor.userId, email: actor.email, role: "authenticated", aud: "authenticated" }, header: {}, signature: new Uint8Array() }, error: null };
    },
    async getUser() {
      const u = actor.userId ? await findUser({ id: actor.userId }) : null;
      return u ? { data: { user: sessionUser(u) }, error: null } : { data: { user: null }, error: { message: "Auth session missing!" } };
    },
    async signInWithPassword({ email, password }: { email: string; password: string }) {
      const { user, error } = await checkPassword(email, password);
      if (!user) return { data: { user: null, session: null }, error: { message: error ?? "Invalid login credentials", status: 400 } };
      await setSession(user);
      return { data: { user: sessionUser(user), session: session(user) }, error: null };
    },
    async signUp({ email, password, options }: { email: string; password: string; options?: { data?: Record<string, unknown> } }) {
      const { user, error } = await createUser({ email, password, user_metadata: options?.data });
      if (!user) return { data: { user: null, session: null }, error: { message: error ?? "Sign-up failed", status: 422 } };
      await setSession(user);
      return { data: { user: sessionUser(user), session: session(user) }, error: null };
    },
    async signOut() {
      await store?.clear();
      return { error: null };
    },
    async updateUser(attrs: { password?: string }) {
      if (!actor.userId) return { data: { user: null }, error: { message: "Auth session missing!" } };
      if (actor.readOnly) return { data: { user: null }, error: { message: GUEST_READ_ONLY } };
      const { user, error } = await updateUser(actor.userId, { password: attrs.password });
      return user ? { data: { user: sessionUser(user) }, error: null } : { data: { user: null }, error: { message: error } };
    },
    admin: {
      async createUser(input: { email: string; password: string; user_metadata?: Record<string, unknown>; app_metadata?: Record<string, unknown> }) {
        const { user, error } = await createUser(input, actor.bootstrap);
        return user ? { data: { user: sessionUser(user) }, error: null } : { data: { user: null }, error: { message: error } };
      },
      async getUserById(id: string) {
        const u = await findUser({ id }, actor.bootstrap);
        if (!u) return { data: { user: null }, error: { message: "User not found" } };
        const { encrypted_password: _omit, ...user } = u;
        void _omit;
        return { data: { user: sessionUser(user) }, error: null };
      },
      async updateUserById(id: string, attrs: Parameters<typeof updateUser>[1]) {
        const { user, error } = await updateUser(id, attrs);
        return user ? { data: { user: sessionUser(user) }, error: null } : { data: { user: null }, error: { message: error } };
      },
    },
  };
}

export function buildDemoClient(actor: DemoActor, store?: SessionStore): SupabaseClient {
  const client = {
    from: (table: string) => new DemoQuery(actor, table),
    rpc: (name: string, args?: Record<string, unknown>) => new DemoRpc(actor, name, args ?? {}),
    auth: authApi(actor, store),
    storage: storageApi(actor),
  };
  return client as unknown as SupabaseClient;
}
