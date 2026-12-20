import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { AuthShell } from "@/features/account/auth-shell";
import { SignupForm } from "@/features/account/auth-forms";

export const metadata: Metadata = { title: "Create an account" };

export default async function SignupPage({ searchParams }: PageProps<"/account/signup">) {
  const [sp, user] = await Promise.all([searchParams, getSessionUser()]);
  if (user) redirect("/account");
  const next = typeof sp.next === "string" && sp.next.startsWith("/") && !sp.next.startsWith("//") ? sp.next : undefined;

  return (
    <AuthShell title="Create your rider account" lead="Keep all your Gokarna rentals in one place. It takes less than a minute.">
      <h2 className="mb-6 font-display text-2xl font-medium">Sign up</h2>
      <SignupForm next={next} />
    </AuthShell>
  );
}
