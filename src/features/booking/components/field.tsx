import { cn } from "@/lib/utils";

/** Label + control + hint + error, wired for screen readers via ids. */
export function Field({
  id,
  label,
  hint,
  error,
  optional,
  className,
  children,
}: {
  id: string;
  label: React.ReactNode;
  hint?: React.ReactNode;
  error?: string;
  optional?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("min-w-0", className)}>
      <label htmlFor={id} className="mb-1.5 flex items-baseline justify-between gap-2 text-sm font-medium">
        <span>{label}</span>
        {optional && <span className="text-xs font-normal text-muted-foreground">Optional</span>}
      </label>
      {children}
      {hint && !error && (
        <p id={`${id}-hint`} className="mt-1.5 text-xs text-muted-foreground">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="mt-1.5 text-xs font-medium text-destructive" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

/** aria props for a control inside <Field>. */
export function fieldAria(id: string, error?: string, hint?: boolean) {
  return {
    id,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": error ? `${id}-error` : hint ? `${id}-hint` : undefined,
  } as const;
}

export const textControl =
  "h-11 w-full min-w-0 rounded-xl border border-input bg-background/60 px-3 text-base transition-colors outline-none placeholder:text-muted-foreground/70 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 md:text-sm dark:bg-input/30";

export const areaControl =
  "min-h-24 w-full min-w-0 rounded-xl border border-input bg-background/60 px-3 py-2.5 text-base transition-colors outline-none placeholder:text-muted-foreground/70 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 md:text-sm dark:bg-input/30";

/** Large selectable card used for radio-like choices. */
export function ChoiceCard({
  checked,
  onSelect,
  title,
  description,
  icon,
  disabled,
  name,
  value,
}: {
  checked: boolean;
  onSelect: () => void;
  title: string;
  description?: React.ReactNode;
  icon?: React.ReactNode;
  disabled?: boolean;
  name: string;
  value: string;
}) {
  return (
    <label
      className={cn(
        "relative flex cursor-pointer gap-3.5 rounded-2xl border bg-card p-4 transition-all has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/40 sm:p-5",
        checked ? "border-primary bg-primary/5 shadow-[0_0_0_1px_var(--primary)]" : "hover:border-foreground/20",
        disabled && "cursor-not-allowed opacity-50",
      )}
    >
      <input type="radio" name={name} value={value} checked={checked} onChange={onSelect} disabled={disabled} className="sr-only" />
      {icon && (
        <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-xl", checked ? "bg-primary text-primary-foreground" : "bg-muted text-foreground/70")}>
          {icon}
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="block font-medium">{title}</span>
        {description && <span className="mt-1 block text-sm text-muted-foreground">{description}</span>}
      </span>
      <span
        className={cn("mt-1 flex size-5 shrink-0 items-center justify-center rounded-full border-2", checked ? "border-primary" : "border-input")}
        aria-hidden
      >
        {checked && <span className="size-2.5 rounded-full bg-primary" />}
      </span>
    </label>
  );
}
