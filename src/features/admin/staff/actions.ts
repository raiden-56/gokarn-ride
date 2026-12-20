"use server";

// Staff & admin account management (super admin only). Profile changes go
// through the signed-in super admin's session so RLS and the
// protect_profile_privileges trigger (last super admin, role changes) apply.
// Auth-level changes (create user, password, ban) need the service role.

import { randomInt } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ALL_PERMISSIONS, assertRole, AuthError } from "@/lib/auth";
import { check, runAction, type ActionResult } from "@/lib/action";
import { normalizePhone } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import type { AppRole } from "@/types/db";

const uuid = z.uuid();
const STAFF_ROLES = ["staff", "admin", "super_admin"] as const;
const ALL_ROLES = ["customer", ...STAFF_ROLES] as const;
const PERMISSION_KEYS = ALL_PERMISSIONS.map((p) => p.key) as [string, ...string[]];
const BAN_FOREVER = "876000h"; // ~100 years

function refresh() {
  revalidatePath("/admin/staff");
  revalidatePath("/admin", "layout");
}

/** 16-character temporary password with upper, lower, digit and symbol (no look-alikes). */
function temporaryPassword(): string {
  const sets = ["ABCDEFGHJKLMNPQRSTUVWXYZ", "abcdefghijkmnopqrstuvwxyz", "23456789", "@#$%&*!?"];
  const all = sets.join("");
  const chars = sets.map((s) => s[randomInt(s.length)]);
  while (chars.length < 16) chars.push(all[randomInt(all.length)]);
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
}

async function loadTarget(userId: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("id, role, is_active, full_name, is_dev_seed").eq("id", uuid.parse(userId)).maybeSingle<{ id: string; role: AppRole; is_active: boolean; full_name: string; is_dev_seed: boolean }>();
  if (!data) throw new Error("Account not found.");
  return { supabase, target: data };
}

async function setBan(userId: string, active: boolean) {
  const { error } = await createAdminClient().auth.admin.updateUserById(userId, { ban_duration: active ? "none" : BAN_FOREVER });
  if (error) throw new Error(`Could not update sign-in access: ${error.message}`);
}

// ------------------------------------------------------------------ create

const createSchema = z.object({
  email: z.email("Enter a valid email").transform((v) => v.toLowerCase()),
  full_name: z.string().trim().min(2, "Name is required").max(80),
  phone: z
    .string()
    .trim()
    .max(20)
    .transform((v, ctx) => {
      if (!v) return null;
      const p = normalizePhone(v);
      if (!p) ctx.addIssue({ code: "custom", message: "Enter a valid mobile number" });
      return p;
    }),
  role: z.enum(STAFF_ROLES),
  permissions: z.array(z.enum(PERMISSION_KEYS)).max(10),
});
export type CreateStaffInput = z.input<typeof createSchema>;

export async function createStaffAccount(input: CreateStaffInput): Promise<ActionResult<{ email: string; password: string }>> {
  return runAction(async () => {
    const me = await assertRole("super_admin");
    const v = createSchema.parse(input);
    const password = temporaryPassword();
    const admin = createAdminClient();
    const { data, error } = await admin.auth.admin.createUser({
      email: v.email,
      password,
      email_confirm: true,
      app_metadata: { role: v.role, must_change_password: true },
      user_metadata: { full_name: v.full_name, phone: v.phone },
    });
    if (error || !data.user) {
      if (error?.message.toLowerCase().includes("already")) throw new Error("An account with this email already exists. Promote it from the customer search instead.");
      throw new Error(error?.message ?? "Could not create the account.");
    }
    const supabase = await createClient();
    // The sign-up trigger creates the profile; make sure the first sign-in forces a new password.
    check(await supabase.from("profiles").update({ must_change_password: true, full_name: v.full_name, phone: v.phone }).eq("id", data.user.id));
    if (v.role === "staff" && v.permissions.length) {
      check(await supabase.from("user_permissions").insert(v.permissions.map((p) => ({ user_id: data.user.id, permission: p, granted_by: me.id }))));
    }
    refresh();
    return { email: v.email, password };
  }, "Account created.");
}

// ------------------------------------------------------------------ role & status

export async function changeRole(userId: string, role: AppRole): Promise<ActionResult<null>> {
  return runAction(async () => {
    const me = await assertRole("super_admin");
    const r = z.enum(ALL_ROLES).parse(role);
    if (userId === me.id) throw new AuthError("You cannot change your own role. Ask another super admin.");
    const { supabase, target } = await loadTarget(userId);
    if (target.role === r) return null;
    check(await supabase.from("profiles").update({ role: r }).eq("id", target.id)); // DB blocks removing the last super admin
    const admin = createAdminClient();
    const { data: u } = await admin.auth.admin.getUserById(target.id);
    const { error } = await admin.auth.admin.updateUserById(target.id, { app_metadata: { ...(u.user?.app_metadata ?? {}), role: r } });
    if (error) console.error("[staff] app_metadata role sync failed", error.message);
    if (r !== "staff") check(await supabase.from("user_permissions").delete().eq("user_id", target.id));
    refresh();
    return null;
  }, "Role updated.");
}

export async function setAccountActive(userId: string, active: boolean): Promise<ActionResult<null>> {
  return runAction(async () => {
    const me = await assertRole("super_admin");
    if (userId === me.id) throw new AuthError("You cannot disable your own account.");
    const { supabase, target } = await loadTarget(userId);
    check(await supabase.from("profiles").update({ is_active: active }).eq("id", target.id)); // DB enforces last super admin
    try {
      await setBan(target.id, active);
    } catch (err) {
      await supabase.from("profiles").update({ is_active: !active }).eq("id", target.id);
      throw err;
    }
    refresh();
    return null;
  }, active ? "Account enabled — they can sign in again." : "Account disabled — they can no longer sign in.");
}

export async function setPermissions(userId: string, permissions: string[]): Promise<ActionResult<null>> {
  return runAction(async () => {
    const me = await assertRole("super_admin");
    const wanted = z.array(z.enum(PERMISSION_KEYS)).max(10).parse(permissions);
    const { supabase, target } = await loadTarget(userId);
    if (target.role !== "staff") throw new Error("Admins already have every permission. Extra permissions apply to staff only.");
    const { data } = await supabase.from("user_permissions").select("permission").eq("user_id", target.id);
    const current = new Set((data ?? []).map((p: { permission: string }) => p.permission));
    const add = wanted.filter((p) => !current.has(p));
    const remove = [...current].filter((p) => !wanted.includes(p));
    if (remove.length) check(await supabase.from("user_permissions").delete().eq("user_id", target.id).in("permission", remove));
    if (add.length) check(await supabase.from("user_permissions").insert(add.map((p) => ({ user_id: target.id, permission: p, granted_by: me.id }))));
    refresh();
    return null;
  }, "Permissions saved.");
}

export async function resetStaffPassword(userId: string): Promise<ActionResult<{ password: string }>> {
  return runAction(async () => {
    const me = await assertRole("super_admin");
    if (userId === me.id) throw new AuthError("Use “Change password” in your account menu for your own password.");
    const { supabase, target } = await loadTarget(userId);
    const password = temporaryPassword();
    const { error } = await createAdminClient().auth.admin.updateUserById(target.id, { password });
    if (error) throw new Error(error.message);
    check(await supabase.from("profiles").update({ must_change_password: true }).eq("id", target.id));
    refresh();
    return { password };
  }, "Temporary password created.");
}

// ------------------------------------------------------------------ go-live

/** Disables every development seed account except the caller's own. */
export async function disableDevSeedAccounts(): Promise<ActionResult<{ disabled: number; selfIsSeed: boolean }>> {
  return runAction(async () => {
    const me = await assertRole("super_admin");
    const supabase = await createClient();
    const { data } = await supabase.from("profiles").select("id").eq("is_dev_seed", true).eq("is_active", true).neq("id", me.id);
    const ids = (data ?? []).map((p: { id: string }) => p.id);
    let disabled = 0;
    for (const id of ids) {
      const { error } = await supabase.from("profiles").update({ is_active: false }).eq("id", id);
      if (error) continue; // e.g. last super admin protection
      await setBan(id, false);
      disabled += 1;
    }
    refresh();
    return { disabled, selfIsSeed: me.profile.is_dev_seed };
  });
}
