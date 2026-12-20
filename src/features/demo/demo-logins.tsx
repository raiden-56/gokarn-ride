"use client";

import { Eye, LogIn } from "lucide-react";
import { Button } from "@/components/ui/button";
import { continueAsGuest } from "./actions";

export interface DemoLogin {
  label: string;
  email: string;
  password: string;
  hint: string;
}

/**
 * Demo deployments only: the public demo accounts, with one-click sign-in.
 * Fills the page's own sign-in form and submits it, so the normal sign-in
 * path (rate limit, role checks, redirects) is what runs.
 */
export function DemoLogins({ logins, emailId, passwordId, next, guest }: { logins: DemoLogin[]; emailId: string; passwordId: string; next?: string; guest?: boolean }) {
  function use(l: DemoLogin) {
    const email = document.getElementById(emailId) as HTMLInputElement | null;
    const password = document.getElementById(passwordId) as HTMLInputElement | null;
    if (!email || !password) return;
    email.value = l.email;
    password.value = l.password;
    email.form?.requestSubmit();
  }
  return (
    <section aria-labelledby="demo-logins" className="rounded-2xl border border-gold/40 bg-gold/10 p-4">
      <h3 id="demo-logins" className="text-sm font-semibold">Demo logins</h3>
      <p className="mt-0.5 text-xs text-muted-foreground">This is a demo with sample data. Nothing is booked or charged, and data resets daily.</p>
      <ul className="mt-3 space-y-2">
        {logins.map((l) => (
          <li key={l.email} className="flex items-center gap-3 rounded-xl bg-background/80 p-2.5">
            <div className="min-w-0 flex-1 text-xs">
              <p className="font-semibold text-foreground">{l.label} <span className="font-normal text-muted-foreground">· {l.hint}</span></p>
              <p className="mt-0.5 truncate font-mono text-muted-foreground">{l.email}</p>
              <p className="font-mono text-muted-foreground">{l.password}</p>
            </div>
            <Button type="button" size="sm" variant="outline" onClick={() => use(l)}>
              <LogIn className="size-3.5" /> Use
            </Button>
          </li>
        ))}
      </ul>
      {guest && (
        <form action={continueAsGuest} className="mt-3">
          <input type="hidden" name="next" value={next ?? "/admin"} />
          <Button type="submit" variant="secondary" className="w-full">
            <Eye className="size-4" /> Continue as guest (read-only)
          </Button>
        </form>
      )}
    </section>
  );
}
