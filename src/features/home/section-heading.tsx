import { Reveal } from "@/components/site/motion";
import { cn } from "@/lib/utils";

export function SectionHeading({
  eyebrow,
  title,
  description,
  action,
  id,
  className,
  tone = "default",
}: {
  eyebrow: string;
  title: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  id?: string;
  className?: string;
  tone?: "default" | "inverse";
}) {
  return (
    <div className={cn("flex flex-col gap-6 md:flex-row md:items-end md:justify-between", className)}>
      <Reveal className="max-w-2xl">
        <p className={cn("eyebrow", tone === "inverse" && "text-gold")}>{eyebrow}</p>
        <h2 id={id} className="mt-3 font-display text-[clamp(2rem,4.6vw,3.4rem)] leading-[1.04] font-medium text-balance">
          {title}
        </h2>
        {description && (
          <p className={cn("mt-4 max-w-xl text-base leading-relaxed text-pretty", tone === "inverse" ? "text-sand/75" : "text-muted-foreground")}>
            {description}
          </p>
        )}
      </Reveal>
      {action && <Reveal delay={0.1} className="shrink-0">{action}</Reveal>}
    </div>
  );
}
