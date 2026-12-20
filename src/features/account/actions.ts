"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { ActionResult } from "@/lib/action";
import { getSessionUser, ROLE_RANK } from "@/lib/auth";
import { siteUrl } from "@/lib/env";
import { normalizePhone } from "@/lib/format";
import { rateLimit } from "@/lib/rate-limit";
import { createClient } from "@/lib/supabase/server";

export type AuthFormState = (ActionResult<{ needsConfirmation?: boolean; email?: string }> & { fieldErrors?: Record<string, string> }) | null;

/** Only same-site relative paths are allowed as post-login destinations. */
function safeNext(next: unknown, fallback = "/account") {
  return typeof next === "string" && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") ? next : fallback;
}

function fieldErrorsOf(err: z.ZodError) {
  const out: Record<string, string> = {};
  for (const i of err.issues) out[i.path.join(".")] ??= i.message;
  return out;
}

const signInSchema = z.object({
  email: z.email("Enter your email address"),
  password: z.string().min(1, "Enter your password"),
  next: z.string().optional(),
});

export async function signInCustomer(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const limit = await rateLimit("customer-login", 10, 10 * 60_000);
  if (!limit.ok) return { ok: false, error: `Too many sign-in attempts. Please wait ${Math.ceil(limit.retryAfter / 60)} min.` };
  const parsed = signInSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message, fieldErrors: fieldErrorsOf(parsed.error) };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email: parsed.data.email, password: parsed.data.password });
  if (error) {
    if (/confirm/i.test(error.message)) return { ok: false, error: "Please confirm your email address first — check your inbox for the link." };
    return { ok: false, error: "Incorrect email or password." };
  }
  const user = await getSessionUser();
  if (!user) {
    await supabase.auth.signOut();
    return { ok: false, error: "This account is not active. Please contact us." };
  }
  revalidatePath("/account", "layout");
  // Staff and admins belong in the console.
  if (ROLE_RANK[user.profile.role] >= ROLE_RANK.staff) redirect("/admin");
  redirect(safeNext(parsed.data.next));
}

const signUpSchema = z
  .object({
    fullName: z.string().trim().min(2, "Enter your full name").max(100),
    phone: z.string().trim().min(10, "Enter a valid mobile number").max(20),
    email: z.email("Enter a valid email address"),
    password: z
      .string()
      .min(8, "Use at least 8 characters")
      .max(72)
      .regex(/[A-Za-z]/, "Include at least one letter")
      .regex(/\d/, "Include at least one number"),
    confirm: z.string(),
    next: z.string().optional(),
    website: z.string().max(0).optional().default(""),
  })
  .refine((v) => v.password === v.confirm, { message: "Passwords do not match", path: ["confirm"] });

export async function signUpCustomer(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const limit = await rateLimit("customer-signup", 5, 30 * 60_000);
  if (!limit.ok) return { ok: false, error: "Too many sign-up attempts from this device. Please try again later." };
  const parsed = signUpSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message, fieldErrors: fieldErrorsOf(parsed.error) };
  if (parsed.data.website) return { ok: false, error: "Unable to create this account." };
  const phone = normalizePhone(parsed.data.phone);
  if (!phone) return { ok: false, error: "Enter a valid mobile number.", fieldErrors: { phone: "Enter a valid mobile number" } };

  const supabase = await createClient();
  // Only user_metadata is set here; roles can never be granted from the client.
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: { full_name: parsed.data.fullName, phone },
      emailRedirectTo: `${siteUrl}/account`,
    },
  });
  if (error) {
    if (/already|registered|exists/i.test(error.message)) {
      return { ok: false, error: "An account with this email already exists. Try signing in.", fieldErrors: { email: "Already registered" } };
    }
    if (/password/i.test(error.message)) return { ok: false, error: error.message, fieldErrors: { password: error.message } };
    return { ok: false, error: "We couldn't create your account. Please try again." };
  }
  if (!data.session) {
    // Email confirmation is enabled: the user must click the link first.
    return { ok: true, data: { needsConfirmation: true, email: parsed.data.email }, message: "Check your email to confirm your account." };
  }
  revalidatePath("/account", "layout");
  redirect(safeNext(parsed.data.next));
}

export async function signOutCustomer() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  revalidatePath("/account", "layout");
  redirect("/account/login?signed_out=1");
}
