"use client";

import { useActionState, useEffect, useRef } from "react";
import Link from "next/link";
import { CheckCircle2, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { changePassword } from "@/features/admin/session-actions";
import { Field } from "./kit";

export function ChangePasswordForm({ first }: { first: boolean }) {
  const [state, action, pending] = useActionState(changePassword, null);
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) {
      toast.success(state.message ?? "Password updated.");
      formRef.current?.reset();
    }
  }, [state]);
  const errors = state && !state.ok ? state.fieldErrors ?? {} : {};
  return (
    <form ref={formRef} action={action} className="space-y-4">
      <Field label="New password" htmlFor="password" hint="At least 10 characters with upper- and lowercase letters and a number." error={errors.password}>
        <Input id="password" name="password" type="password" autoComplete="new-password" required minLength={10} className="h-10" aria-invalid={!!errors.password} />
      </Field>
      <Field label="Confirm new password" htmlFor="confirm" error={errors.confirm}>
        <Input id="confirm" name="confirm" type="password" autoComplete="new-password" required className="h-10" aria-invalid={!!errors.confirm} />
      </Field>
      {state && !state.ok && !errors.password && !errors.confirm && (
        <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {state.error}
        </p>
      )}
      {state?.ok && (
        <p className="flex items-center gap-2 rounded-lg bg-primary/10 px-3 py-2 text-sm text-primary">
          <CheckCircle2 className="size-4" /> Password updated.
          {first && (
            <Link href="/admin" className={buttonVariants({ variant: "link", size: "sm" })}>
              Continue to the dashboard
            </Link>
          )}
        </p>
      )}
      <Button type="submit" disabled={pending} className="h-10">
        {pending && <Loader2 className="size-4 animate-spin" />} Update password
      </Button>
    </form>
  );
}
