import Link from "next/link";
import { isDemoMode } from "@/lib/demo/accounts";

/**
 * Demo deployments only: a small notice that the site runs on sample data.
 * On phones it is a plain strip at the very end of the page, so it never sits
 * on top of content or the floating WhatsApp button; from `sm` up it floats as
 * a pill in the bottom-left corner.
 */
export function DemoBar() {
  if (!isDemoMode) return null;
  return (
    <div className="bg-ink px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] text-center text-xs leading-snug text-sand sm:fixed sm:bottom-4 sm:left-4 sm:z-40 sm:max-w-[calc(100vw-7rem)] sm:rounded-full sm:bg-ink/95 sm:px-3.5 sm:py-2 sm:text-left sm:shadow-lg sm:backdrop-blur">
      <span className="font-semibold text-gold">Demo</span>
      <span> · sample data, nothing is booked or charged</span>
      {" · "}
      <Link href="/admin/login" className="underline underline-offset-2 hover:text-gold">
        Owner dashboard
      </Link>
    </div>
  );
}
