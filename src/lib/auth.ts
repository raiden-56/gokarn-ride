import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { AppRole, Profile } from "@/types/db";

export const ROLE_RANK: Record<AppRole, number> = { super_admin: 100, admin: 50, staff: 10, customer: 0 };

export type Permission =
  | "payments.record"
  | "payments.verify"
  | "bookings.view_all"
  | "deliveries.manage"
  | "customers.view_documents";

export const ALL_PERMISSIONS: { key: Permission; label: string }[] = [
  { key: "payments.record", label: "Record payments and deposits" },
  { key: "payments.verify", label: "Verify payments and refund deposits" },
  { key: "bookings.view_all", label: "View all bookings (not only assigned)" },
  { key: "deliveries.manage", label: "Assign and manage deliveries" },
  { key: "customers.view_documents", label: "View customer identity documents" },
];

export interface SessionUser {
  id: string;
  email: string | null;
  profile: Profile;
  permissions: Permission[];
}

/** Current signed-in user with profile & permissions (cached per request). */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId) return null;
  const [{ data: profile }, { data: perms }] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", userId).single<Profile>(),
    supabase.from("user_permissions").select("permission").eq("user_id", userId),
  ]);
  if (!profile || !profile.is_active) return null;
  return {
    id: userId,
    email: (claims.claims.email as string | undefined) ?? profile.email,
    profile,
    permissions: (perms ?? []).map((p: { permission: string }) => p.permission as Permission),
  };
});

export function hasMinRole(user: SessionUser | null, role: AppRole): boolean {
  return !!user && ROLE_RANK[user.profile.role] >= ROLE_RANK[role];
}

export function hasPermission(user: SessionUser | null, permission: Permission): boolean {
  if (!user) return false;
  if (hasMinRole(user, "admin")) return true;
  return user.profile.role === "staff" && user.permissions.includes(permission);
}

/** For admin pages/layouts: redirects when the user lacks the role. */
export async function requireRole(role: AppRole, next = "/admin"): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect(`/admin/login?next=${encodeURIComponent(next)}`);
  if (!hasMinRole(user, role)) redirect(user.profile.role === "customer" ? "/account" : "/admin?denied=1");
  return user;
}

export class AuthError extends Error {}

/** For server actions: throws (caught by action wrappers) instead of redirecting. */
export async function assertRole(role: AppRole): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) throw new AuthError("Please sign in again.");
  if (!hasMinRole(user, role)) throw new AuthError("You do not have permission to do this.");
  return user;
}

export async function assertPermission(permission: Permission): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) throw new AuthError("Please sign in again.");
  if (!hasPermission(user, permission)) throw new AuthError("You do not have permission to do this.");
  return user;
}
