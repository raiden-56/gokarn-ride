import type { Metadata } from "next";
import Link from "next/link";
import { LogoMark } from "@/components/site/logo";
import { RetryButton } from "@/features/pwa/retry-button";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "You're offline",
  robots: { index: false, follow: false },
};

/** Fallback served by the service worker when a page can't be loaded. Must not depend on the network. */
export default function OfflinePage() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-background px-5 py-16">
      <div className="w-full max-w-md text-center">
        <LogoMark className="mx-auto size-14" />
        <p className="eyebrow mt-8">No connection</p>
        <h1 className="mt-3 font-display text-4xl leading-tight font-medium text-balance">The signal dropped somewhere along the coast</h1>
        <p className="mt-4 text-muted-foreground">
          You&apos;re offline right now. Pages you&apos;ve visited recently may still open. Booking, quotes and tracking need a connection — try again once you&apos;re back online.
        </p>
        <div className="mt-8 flex flex-col items-center gap-3">
          <RetryButton />
          <Link href="/" className="text-sm font-semibold text-primary underline-offset-4 hover:underline">Go to the home page</Link>
        </div>
        <p className="mt-10 rounded-2xl border bg-card px-4 py-3 text-xs text-muted-foreground">
          Mobile signal is weak around Yana and on parts of the coastal trail. Save your booking reference and our phone number before you ride.
        </p>
      </div>
    </main>
  );
}
