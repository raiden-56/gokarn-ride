import Link from "next/link";
import { cn } from "@/lib/utils";

/** URL-driven tab bar (works in Server Components, keeps tabs shareable). */
export function LinkTabs({ tabs, active, className }: { tabs: { href: string; label: React.ReactNode; key: string; count?: number }[]; active: string; className?: string }) {
  return (
    <nav className={cn("-mx-4 mb-5 overflow-x-auto px-4 lg:mx-0 lg:px-0", className)} aria-label="Sections">
      <ul className="inline-flex min-w-max gap-1 rounded-xl border bg-card p-1">
        {tabs.map((t) => {
          const on = t.key === active;
          return (
            <li key={t.key}>
              <Link
                href={t.href}
                scroll={false}
                aria-current={on ? "page" : undefined}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors",
                  on ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                {t.label}
                {t.count !== undefined && (
                  <span className={cn("rounded-full px-1.5 text-[11px] tabular", on ? "bg-primary-foreground/20" : "bg-muted")}>{t.count}</span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
