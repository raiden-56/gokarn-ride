"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getSessionUser, ROLE_RANK } from "@/lib/auth";
import { rateLimit } from "@/lib/rate-limit";
import { runAction, type ActionResult } from "@/lib/action";

const signInSchema = z.object({
  email: z.email("Enter your email"),
  password: z.string().min(6, "Enter your password"),
  next: z.string().optional(),
});

/** Staff/admin sign-in. Customers are sent to their own account area. */
export async function signInAdmin(_prev: ActionResult<null> | null, formData: FormData): Promise<ActionResult<null>> {
  const limit = await rateLimit("admin-login", 8, 10 * 60_000);
  if (!limit.ok) return { ok: false, error: "Too many sign-in attempts. Please wait a few minutes." };
  const parsed = signInSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email: parsed.data.email, password: parsed.data.password });
  if (error) return { ok: false, error: "Incorrect email or password." };
  const user = await getSessionUser();
  if (!user || ROLE_RANK[user.profile.role] < ROLE_RANK.staff) {
    await supabase.auth.signOut();
    return { ok: false, error: "This account does not have admin access." };
  }
  const next = parsed.data.next?.startsWith("/admin") ? parsed.data.next : "/admin";
  redirect(user.profile.must_change_password ? "/admin/account?first=1" : next);
}

export async function signOutAdmin() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/admin/login");
}

const passwordSchema = z
  .object({
    password: z
      .string()
      .min(10, "Use at least 10 characters")
      .regex(/[A-Z]/, "Include an uppercase letter")
      .regex(/[a-z]/, "Include a lowercase letter")
      .regex(/\d/, "Include a number"),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { message: "Passwords do not match", path: ["confirm"] });

export async function changePassword(_prev: ActionResult<null> | null, formData: FormData): Promise<ActionResult<null>> {
  return runAction(async () => {
    const user = await getSessionUser();
    if (!user) throw new Error("Please sign in again.");
    const input = passwordSchema.parse(Object.fromEntries(formData));
    const supabase = await createClient();
    const { error } = await supabase.auth.updateUser({ password: input.password });
    if (error) throw new Error(error.message);
    await supabase.from("profiles").update({ must_change_password: false }).eq("id", user.id);
    return null;
  }, "Password updated.");
}

export async function markNotificationsRead() {
  const user = await getSessionUser();
  if (!user) return;
  const supabase = await createClient();
  await supabase.from("notifications").update({ read_at: new Date().toISOString(), read_by: user.id }).is("read_at", null);
  revalidatePath("/admin", "layout");
}
