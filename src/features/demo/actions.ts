"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { isDemoMode, GUEST_USER_ID, DEMO_ACCOUNTS } from "@/lib/demo/accounts";
import { DEMO_SESSION_COOKIE, encodeSession } from "@/lib/demo/auth";

/** Demo only: opens the admin console as the read-only guest (no password). */
export async function continueAsGuest(formData: FormData) {
  if (!isDemoMode) redirect("/admin/login");
  const { value, maxAge } = encodeSession(GUEST_USER_ID, DEMO_ACCOUNTS.guest.email);
  (await cookies()).set(DEMO_SESSION_COOKIE, value, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge });
  const next = String(formData.get("next") ?? "");
  redirect(next.startsWith("/admin") && !next.startsWith("/admin/login") ? next : "/admin");
}
