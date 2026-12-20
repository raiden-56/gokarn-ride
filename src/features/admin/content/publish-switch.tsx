"use client";

import { useId, useState } from "react";
import { Switch } from "@/components/ui/switch";
import type { ActionResult } from "@/lib/action";
import { useActionRunner } from "./form-kit";

/** Optimistic on/off switch bound to a server action. */
export function ActionSwitch({
  checked, action, label = "Published", offLabel = "Hidden", showLabel = true, disabled,
}: { checked: boolean; action: (value: boolean) => Promise<ActionResult<null>>; label?: string; offLabel?: string; showLabel?: boolean; disabled?: boolean }) {
  const [value, setValue] = useState(checked);
  const { pending, run } = useActionRunner();
  const id = useId();
  const [prevChecked, setPrevChecked] = useState(checked);
  if (checked !== prevChecked) {
    setPrevChecked(checked);
    setValue(checked);
  }
  return (
    <span className="inline-flex items-center gap-2">
      <Switch
        id={id}
        checked={value}
        disabled={pending || disabled}
        aria-label={label}
        onCheckedChange={(v) => {
          setValue(v);
          run(() => action(v), { onError: () => setValue(!v) });
        }}
      />
      {showLabel && (
        <label htmlFor={id} className="text-xs text-muted-foreground">
          {value ? label : offLabel}
        </label>
      )}
    </span>
  );
}
