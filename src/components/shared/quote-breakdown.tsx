import { formatDateKey, formatDays, formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";

export interface BreakdownItem {
  kind: string;
  label: string;
  date?: string | null;
  category?: string | null;
  quantity?: number;
  unit_amount?: number;
  amount: number;
}

const CATEGORY_TONE: Record<string, string> = {
  weekend: "text-coral",
  festival: "text-coral",
  holiday: "text-coral",
  demand: "text-coral",
  "long weekend": "text-coral",
  season: "text-[#9a6a2f] dark:text-gold",
};

/** Transparent, itemised quotation used on the website, tracking page and admin. */
export function QuoteBreakdown({
  items,
  chargeableDays,
  total,
  deposit,
  advance,
  paid,
  notes,
  className,
  compact,
}: {
  items: BreakdownItem[];
  chargeableDays?: number;
  total: number;
  deposit?: number;
  advance?: number;
  paid?: number;
  notes?: string[];
  className?: string;
  compact?: boolean;
}) {
  const dayItems = items.filter((i) => ["rental_day", "partial_day", "hourly", "extension"].includes(i.kind));
  const others = items.filter((i) => !dayItems.includes(i));
  const rental = dayItems.reduce((n, i) => n + Number(i.amount), 0);
  return (
    <div className={cn("space-y-4 text-sm", className)}>
      {dayItems.length > 0 && (
        <div>
          <div className="mb-2 flex items-baseline justify-between">
            <p className="font-medium">Rental{chargeableDays ? ` · ${formatDays(chargeableDays)}` : ""}</p>
            <p className="tabular font-medium">{formatINR(rental)}</p>
          </div>
          <ul className={cn("space-y-1.5 border-l-2 border-primary/20 pl-3", compact && "max-h-40 overflow-y-auto")} data-lenis-prevent>
            {dayItems.map((i, idx) => (
              <li key={idx} className="flex items-baseline justify-between gap-3 text-muted-foreground">
                <span className="min-w-0 truncate">
                  {i.date ? <span className="text-foreground/80">{formatDateKey(i.date)}</span> : null}
                  {i.date ? " · " : ""}
                  <span className={cn(i.category && CATEGORY_TONE[i.category])}>{i.date ? i.label.replace(/^\w{3}( · )?/, "") || i.category || "Standard" : i.label}</span>
                </span>
                <span className="tabular shrink-0">{formatINR(i.amount)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {others.length > 0 && (
        <ul className="space-y-1.5">
          {others.map((i, idx) => (
            <li key={idx} className="flex items-baseline justify-between gap-3">
              <span className={cn("min-w-0", Number(i.amount) < 0 ? "text-primary" : "text-foreground/90")}>{i.label}</span>
              <span className={cn("tabular shrink-0", Number(i.amount) < 0 && "text-primary")}>
                {Number(i.amount) < 0 ? `− ${formatINR(Math.abs(Number(i.amount)))}` : formatINR(i.amount)}
              </span>
            </li>
          ))}
        </ul>
      )}
      <div className="space-y-1.5 border-t border-dashed pt-3">
        <div className="flex items-baseline justify-between">
          <span className="font-semibold">Rental total</span>
          <span className="tabular font-display text-xl font-semibold">{formatINR(total)}</span>
        </div>
        {deposit !== undefined && deposit > 0 && (
          <div className="flex items-baseline justify-between text-muted-foreground">
            <span>Refundable security deposit</span>
            <span className="tabular">{formatINR(deposit)}</span>
          </div>
        )}
        {advance !== undefined && advance > 0 && (
          <div className="flex items-baseline justify-between text-muted-foreground">
            <span>Advance to confirm</span>
            <span className="tabular">{formatINR(advance)}</span>
          </div>
        )}
        {paid !== undefined && (
          <div className="flex items-baseline justify-between text-muted-foreground">
            <span>Paid (verified)</span>
            <span className="tabular">{formatINR(paid)}</span>
          </div>
        )}
        {paid !== undefined && (
          <div className="flex items-baseline justify-between font-medium">
            <span>Balance due</span>
            <span className="tabular">{formatINR(Math.max(0, total - paid))}</span>
          </div>
        )}
      </div>
      {notes && notes.length > 0 && (
        <ul className="space-y-1 text-xs text-muted-foreground">
          {notes.map((n) => (
            <li key={n}>· {n}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
