import { Pin, Sparkles, Tag } from "lucide-react";

/** Explains the order in which the pricing engine picks a daily rate. */
export function PrecedenceNote() {
  const steps = [
    { icon: Pin, title: "Calendar price", body: "A custom price set for that vehicle and date always wins.", tone: "text-primary" },
    {
      icon: Sparkles,
      title: "Highest-priority live rule",
      body: "Otherwise the matching published rule with the highest priority applies (a vehicle-specific rule beats an all-vehicle rule on ties).",
      tone: "text-[#9a6a2f] dark:text-gold",
    },
    { icon: Tag, title: "Base daily rate", body: "If nothing else matches, the vehicle's base rate from My Fleet is used.", tone: "text-muted-foreground" },
  ];
  return (
    <ol className="space-y-3 text-sm">
      {steps.map((s, i) => (
        <li key={s.title} className="flex gap-3">
          <span className="flex size-7 shrink-0 items-center justify-center rounded-full border bg-background text-xs font-semibold">{i + 1}</span>
          <div>
            <p className="flex items-center gap-1.5 font-medium">
              <s.icon className={`size-4 ${s.tone}`} /> {s.title}
            </p>
            <p className="text-muted-foreground">{s.body}</p>
          </div>
        </li>
      ))}
      <li className="pl-10 text-xs text-muted-foreground">
        Duration discounts are applied after the daily prices are added up, and only to rentals of the minimum length. Confirmed bookings keep the price they were quoted.
      </li>
    </ol>
  );
}
