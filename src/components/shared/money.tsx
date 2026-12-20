import { formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";

export function Money({ value, className, precise }: { value: number | null | undefined; className?: string; precise?: boolean }) {
  return <span className={cn("tabular", className)}>{formatINR(value, precise)}</span>;
}
