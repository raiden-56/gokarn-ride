import type { Metadata } from "next";
import { LoginForm } from "./login-form";
import { LogoMark } from "@/components/site/logo";
import { DEMO_ACCOUNTS, isDemoMode } from "@/lib/demo/accounts";
import { DemoLogins } from "@/features/demo/demo-logins";

export const metadata: Metadata = { title: "Admin sign in", robots: { index: false } };

export default async function AdminLoginPage({ searchParams }: PageProps<"/admin/login">) {
  const { next } = await searchParams;
  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <div className="relative hidden overflow-hidden bg-lagoon-deep lg:block">
        <div className="absolute inset-0 bg-[radial-gradient(80%_60%_at_30%_20%,#d5a36b40,transparent),radial-gradient(70%_50%_at_80%_90%,#e8754533,transparent)]" />
        <div className="relative flex h-full flex-col justify-between p-12 text-sand">
          <LogoMark className="size-12" />
          <div className="space-y-4">
            <p className="eyebrow text-gold">Operations console</p>
            <h1 className="font-display text-5xl leading-tight">Every booking, every scooter, one calm screen.</h1>
            <p className="max-w-md text-sand/70">Approve requests, verify payments, schedule deliveries and keep the fleet moving.</p>
          </div>
        </div>
      </div>
      <div className="flex items-center justify-center p-6">
        <div className="w-full max-w-sm space-y-8">
          <div className="space-y-2">
            <LogoMark className="size-10 lg:hidden" />
            <h2 className="font-display text-3xl">Sign in</h2>
            <p className="text-sm text-muted-foreground">Staff and admin accounts only.</p>
          </div>
          <LoginForm next={typeof next === "string" ? next : undefined} />
          {isDemoMode && (
            <DemoLogins
              emailId="email"
              passwordId="password"
              guest
              next={typeof next === "string" ? next : undefined}
              logins={[
                { label: DEMO_ACCOUNTS.owner.label, email: DEMO_ACCOUNTS.owner.email, password: DEMO_ACCOUNTS.owner.password, hint: "everything" },
                { label: DEMO_ACCOUNTS.staff.label, email: DEMO_ACCOUNTS.staff.email, password: DEMO_ACCOUNTS.staff.password, hint: "daily operations" },
              ]}
            />
          )}
        </div>
      </div>
    </div>
  );
}
