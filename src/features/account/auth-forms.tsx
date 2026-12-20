"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { Eye, EyeOff, Loader2, MailCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { signInCustomer, signUpCustomer, type AuthFormState } from "./actions";

function FieldError({ id, msg }: { id: string; msg?: string }) {
  return msg ? <p id={id} className="text-xs text-destructive">{msg}</p> : null;
}

function PasswordInput({ id, name, autoComplete, invalid, describedBy }: { id: string; name: string; autoComplete: string; invalid?: boolean; describedBy?: string }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <Input id={id} name={name} type={show ? "text" : "password"} autoComplete={autoComplete} required className="h-12 pr-11 text-base" aria-invalid={invalid} aria-describedby={describedBy} />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        className="absolute top-1/2 right-1.5 flex size-9 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground hover:text-foreground"
        aria-label={show ? "Hide password" : "Show password"}
        aria-pressed={show}
      >
        {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </div>
  );
}

export function LoginForm({ next }: { next?: string }) {
  const [state, action, pending] = useActionState<AuthFormState, FormData>(signInCustomer, null);
  const fe = state && !state.ok ? state.fieldErrors ?? {} : {};
  return (
    <form action={action} className="space-y-5" noValidate>
      <input type="hidden" name="next" value={next ?? "/account"} />
      <div className="space-y-1.5">
        <Label htmlFor="login-email">Email</Label>
        <Input id="login-email" name="email" type="email" autoComplete="email" required className="h-12 text-base" aria-invalid={!!fe.email} aria-describedby={fe.email ? "login-email-err" : undefined} />
        <FieldError id="login-email-err" msg={fe.email} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="login-password">Password</Label>
        <PasswordInput id="login-password" name="password" autoComplete="current-password" invalid={!!fe.password} />
      </div>
      {state && !state.ok && (
        <p role="alert" className="rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">{state.error}</p>
      )}
      <Button type="submit" disabled={pending} className="h-12 w-full rounded-full text-base">
        {pending && <Loader2 className="size-4 animate-spin" />} Sign in
      </Button>
      <p className="text-center text-sm text-muted-foreground">
        New here? <Link href={`/account/signup${next ? `?next=${encodeURIComponent(next)}` : ""}`} className="font-semibold text-primary hover:underline">Create an account</Link>
      </p>
    </form>
  );
}

export function SignupForm({ next }: { next?: string }) {
  const [state, action, pending] = useActionState<AuthFormState, FormData>(signUpCustomer, null);
  const fe = state && !state.ok ? state.fieldErrors ?? {} : {};

  if (state?.ok && state.data.needsConfirmation) {
    return (
      <div role="status" className="space-y-3 text-center">
        <MailCheck className="mx-auto size-10 text-primary" aria-hidden />
        <p className="font-display text-2xl">Confirm your email</p>
        <p className="text-muted-foreground">
          We&apos;ve sent a confirmation link to <b className="font-semibold text-foreground">{state.data.email}</b>. Open it to activate your account, then sign in.
        </p>
        <Link href="/account/login" className="inline-block pt-2 font-semibold text-primary hover:underline">Go to sign in</Link>
      </div>
    );
  }

  return (
    <form action={action} className="space-y-5" noValidate>
      <input type="hidden" name="next" value={next ?? "/account"} />
      <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label htmlFor="su-website">Website</label>
        <input id="su-website" name="website" type="text" tabIndex={-1} autoComplete="off" />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="su-name">Full name</Label>
        <Input id="su-name" name="fullName" autoComplete="name" required className="h-12 text-base" aria-invalid={!!fe.fullName} aria-describedby={fe.fullName ? "su-name-err" : undefined} />
        <FieldError id="su-name-err" msg={fe.fullName} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="su-phone">Mobile number</Label>
        <Input id="su-phone" name="phone" type="tel" inputMode="tel" autoComplete="tel" required className="h-12 text-base" aria-invalid={!!fe.phone} aria-describedby="su-phone-hint" />
        <p id="su-phone-hint" className="text-xs text-muted-foreground">Use the number you book with — we use it to match your bookings and reach you on WhatsApp.</p>
        <FieldError id="su-phone-err" msg={fe.phone} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="su-email">Email</Label>
        <Input id="su-email" name="email" type="email" autoComplete="email" required className="h-12 text-base" aria-invalid={!!fe.email} />
        <FieldError id="su-email-err" msg={fe.email} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="su-password">Password</Label>
          <PasswordInput id="su-password" name="password" autoComplete="new-password" invalid={!!fe.password} describedBy="su-pw-hint" />
          <FieldError id="su-pw-err" msg={fe.password} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="su-confirm">Confirm password</Label>
          <PasswordInput id="su-confirm" name="confirm" autoComplete="new-password" invalid={!!fe.confirm} />
          <FieldError id="su-confirm-err" msg={fe.confirm} />
        </div>
      </div>
      <p id="su-pw-hint" className="-mt-2 text-xs text-muted-foreground">At least 8 characters, with a letter and a number.</p>
      {state && !state.ok && (
        <p role="alert" className="rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">{state.error}</p>
      )}
      <Button type="submit" disabled={pending} className="h-12 w-full rounded-full text-base">
        {pending && <Loader2 className="size-4 animate-spin" />} Create account
      </Button>
      <p className="text-center text-xs text-muted-foreground">
        By creating an account you agree to our <Link href="/terms" className="underline underline-offset-2">rental terms</Link>.
      </p>
      <p className="text-center text-sm text-muted-foreground">
        Already have an account? <Link href={`/account/login${next ? `?next=${encodeURIComponent(next)}` : ""}`} className="font-semibold text-primary hover:underline">Sign in</Link>
      </p>
    </form>
  );
}
