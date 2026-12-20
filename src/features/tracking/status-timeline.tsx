import { Check, X } from "lucide-react";
import { BOOKING_STATUS } from "@/lib/status";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { BookingStatus } from "@/types/db";

const FLOW: { label: string; statuses: BookingStatus[] }[] = [
  { label: "Request received", statuses: ["new_request", "pending_confirmation", "quotation_sent"] },
  { label: "Approved · vehicle held", statuses: ["awaiting_payment"] },
  { label: "Confirmed", statuses: ["confirmed"] },
  { label: "On the road", statuses: ["handed_over", "active"] },
  { label: "Returned", statuses: ["returned"] },
  { label: "Completed", statuses: ["completed"] },
];

const NEGATIVE: BookingStatus[] = ["cancelled", "rejected", "no_show", "expired"];

export function isBookingStatus(s: string): s is BookingStatus {
  return s in BOOKING_STATUS;
}

export function StatusTimeline({ status, history, createdAt }: { status: BookingStatus; history: { status: string; at: string }[]; createdAt: string }) {
  const stepOf = (s: string) => FLOW.findIndex((f) => (f.statuses as string[]).includes(s));
  const negative = NEGATIVE.includes(status);
  const reached = negative ? Math.max(0, ...history.map((h) => stepOf(h.status))) : Math.max(0, stepOf(status));
  const timeFor = (i: number) => {
    const h = history.find((x) => (FLOW[i].statuses as string[]).includes(x.status));
    return h?.at ?? (i === 0 ? createdAt : null);
  };
  const endAt = negative ? [...history].reverse().find((h) => h.status === status)?.at : null;
  const steps = negative ? FLOW.slice(0, reached + 1) : FLOW;

  return (
    <ol className="relative space-y-0" aria-label="Booking progress">
      {steps.map((step, i) => {
        const done = i < reached || (i === reached && (negative || status === "completed"));
        const current = !negative && i === reached && status !== "completed";
        const at = i <= reached ? timeFor(i) : null;
        const last = i === steps.length - 1 && !negative;
        return (
          <li key={step.label} className="relative flex gap-4 pb-6 last:pb-0">
            {!last && <span aria-hidden className={cn("absolute top-7 bottom-0 left-[13px] w-0.5", i < reached ? "bg-primary" : "bg-border")} />}
            <span
              className={cn(
                "relative z-10 flex size-7 shrink-0 items-center justify-center rounded-full border-2 text-xs font-bold",
                done && "border-primary bg-primary text-primary-foreground",
                current && "border-primary bg-background text-primary ring-4 ring-primary/15",
                !done && !current && "border-border bg-background text-muted-foreground",
              )}
            >
              {done ? <Check className="size-3.5" aria-hidden /> : i + 1}
            </span>
            <div className="min-w-0 pt-0.5">
              <p className={cn("font-medium", !done && !current && "text-muted-foreground")}>
                {step.label}
                {current && <span className="sr-only"> (current step)</span>}
              </p>
              {current && <p className="text-sm text-primary">{BOOKING_STATUS[status].customer}</p>}
              {at && <p className="text-xs text-muted-foreground tabular">{formatDateTime(at)}</p>}
            </div>
          </li>
        );
      })}
      {negative && (
        <li className="relative flex gap-4">
          <span className="relative z-10 flex size-7 shrink-0 items-center justify-center rounded-full bg-destructive text-white">
            <X className="size-3.5" aria-hidden />
          </span>
          <div className="pt-0.5">
            <p className="font-medium text-destructive">{BOOKING_STATUS[status].customer}</p>
            {endAt && <p className="text-xs text-muted-foreground tabular">{formatDateTime(endAt)}</p>}
          </div>
        </li>
      )}
    </ol>
  );
}
