import Link from "next/link";
import { cn } from "@/lib/utils";

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={cn("size-9", className)} aria-hidden>
      <rect width="40" height="40" rx="12" fill="#176b59" />
      <circle cx="27" cy="13" r="5" fill="#d5a36b" />
      <path d="M5 27c4-3 8-3 12 0s8 3 12 0 6-2 6-2v9H5z" fill="#f6f3eb" opacity=".95" />
      <path d="M5 22c4-3 8-3 12 0s8 3 12 0 6-2 6-2" fill="none" stroke="#f6f3eb" strokeWidth="1.6" strokeLinecap="round" opacity=".55" />
    </svg>
  );
}

export function Logo({ name = "Gokarna Ride", className, light }: { name?: string; className?: string; light?: boolean }) {
  return (
    <Link href="/" className={cn("group inline-flex items-center gap-2.5", className)} aria-label={`${name} — home`}>
      <LogoMark className="transition-transform duration-500 group-hover:rotate-[-8deg]" />
      <span className={cn("font-display text-xl font-semibold tracking-tight", light ? "text-sand" : "text-foreground")}>{name}</span>
    </Link>
  );
}
