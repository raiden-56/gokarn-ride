import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSessionUser, ROLE_RANK } from "@/lib/auth";
import { AuthShell } from "@/features/account/auth-shell";
import { LoginForm } from "@/features/account/auth-forms";
import { DEMO_ACCOUNTS, isDemoMode } from "@/lib/demo/accounts";
import { DemoLogins } from "@/features/demo/demo-logins";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: PageProps<"/account/login">) {
  const [sp, user] = await Promise.all([searchParams, getSessionUser()]);
  if (user) redirect(ROLE_RANK[user.profile.role] >= ROLE_RANK.staff ? "/admin" : "/account");
  const next = typeof sp.next === "string" && sp.next.startsWith("/") && !sp.next.startsWith("//") ? sp.next : undefined;

  return (
    <AuthShell
      title="Welcome back"
      lead="Sign in to see your bookings, their status and what happens next."
      notice={
        sp.signed_out ? (
          <p role="status" className="mb-5 rounded-xl bg-primary/10 px-4 py-3 text-sm text-primary">You&apos;ve been signed out.</p>
        ) : null
      }
    >
      <h2 className="mb-6 font-display text-2xl font-medium">Sign in</h2>
      <LoginForm next={next} />
      {isDemoMode && (
        <div className="mt-6">
          <DemoLogins
            emailId="login-email"
            passwordId="login-password"
            logins={[{ label: DEMO_ACCOUNTS.customer.label, email: DEMO_ACCOUNTS.customer.email, password: DEMO_ACCOUNTS.customer.password, hint: "has bookings" }]}
          />
        </div>
      )}
    </AuthShell>
  );
}
