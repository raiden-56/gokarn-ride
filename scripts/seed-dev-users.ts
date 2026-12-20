/**
 * Creates DEVELOPMENT-ONLY login accounts on a LOCAL Supabase stack.
 *
 *   npm run seed:users
 *
 * Refuses to run against anything that is not localhost unless
 * ALLOW_REMOTE_DEV_SEED=yes is set explicitly (e.g. a throwaway staging
 * project). Never run this against production. Seed accounts are flagged
 * (profiles.is_dev_seed = true) and must be deleted or disabled before launch.
 */
import { config } from "dotenv";
import { createClient } from "@supabase/supabase-js";

config({ path: ".env.local" });

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
const isLocal = /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?/.test(url);

if (process.env.NODE_ENV === "production") {
  console.error("Refusing to seed development users with NODE_ENV=production.");
  process.exit(1);
}
if (!isLocal && process.env.ALLOW_REMOTE_DEV_SEED !== "yes") {
  console.error(`Refusing to seed development users on a non-local Supabase URL (${url}).`);
  process.exit(1);
}
if (!serviceKey) {
  console.error("SUPABASE_SERVICE_ROLE_KEY is missing.");
  process.exit(1);
}

const accounts = [
  {
    email: process.env.DEV_SUPER_ADMIN_EMAIL ?? "admin@gokarnaride.local",
    password: process.env.DEV_SUPER_ADMIN_PASSWORD ?? "Gokarna@123",
    role: "super_admin",
    full_name: "Dev Super Admin",
    permissions: [] as string[],
  },
  {
    email: process.env.DEV_STAFF_EMAIL ?? "staff@gokarnaride.local",
    password: process.env.DEV_STAFF_PASSWORD ?? "Staff@12345",
    role: "staff",
    full_name: "Dev Staff",
    permissions: ["payments.record", "bookings.view_all", "deliveries.manage"],
  },
];

const db = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

async function main() {
  const { data: list, error: listError } = await db.auth.admin.listUsers({ perPage: 1000 });
  if (listError) throw listError;
  for (const a of accounts) {
    let user = list.users.find((u) => u.email === a.email);
    if (user) {
      await db.auth.admin.updateUserById(user.id, { password: a.password, app_metadata: { role: a.role, dev_seed: true } });
      console.log(`↻ updated ${a.email}`);
    } else {
      const { data, error } = await db.auth.admin.createUser({
        email: a.email,
        password: a.password,
        email_confirm: true,
        user_metadata: { full_name: a.full_name },
        app_metadata: { role: a.role, dev_seed: true },
      });
      if (error) throw error;
      user = data.user;
      console.log(`✓ created ${a.email}`);
    }
    await db.from("profiles").update({ role: a.role, full_name: a.full_name, is_dev_seed: true, is_active: true }).eq("id", user.id);
    for (const p of a.permissions) {
      await db.from("user_permissions").upsert({ user_id: user.id, permission: p }, { onConflict: "user_id,permission" });
    }
  }
  console.log("\nDevelopment accounts are ready (local only). Change or delete them before going live.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
