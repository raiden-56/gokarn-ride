import Link from "next/link";
import { isDemoMode } from "@/lib/demo/accounts";

/** Demo deployments only: a small notice that the site runs on sample data. */
export function DemoBar() {
  if (!isDemoMode) return null;
  return (
    <div className="fixed bottom-4 left-4 z-40 max-w-[calc(100vw-6.5rem)] rounded-full bg-ink/95 px-3.5 py-2 text-[11px] leading-tight text-sand shadow-lg backdrop-blur sm:text-xs">
      <span className="font-semibold text-gold">Demo</span>
      <span className="hidden sm:inline"> · sample data, nothing is booked or charged</span>
      {" · "}
      <Link href="/admin/login" className="underline underline-offset-2 hover:text-gold">
        Owner dashboard
      </Link>
    </div>
  );
}
