"use client";

import Link from "next/link";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { windowFromParams, windowQuery } from "./lib";

function WithQuery({ href, className, children }: { href: string; className?: string; children: React.ReactNode }) {
  const sp = useSearchParams();
  const q = windowQuery(windowFromParams(new URLSearchParams(sp.toString())));
  return (
    <Link href={`${href}${q}`} className={className}>
      {children}
    </Link>
  );
}

/** Link that carries the date window from the current URL (works on cached pages). */
export function BookLink({ href, className, children }: { href: string; className?: string; children: React.ReactNode }) {
  return (
    <Suspense
      fallback={
        <Link href={href} className={className}>
          {children}
        </Link>
      }
    >
      <WithQuery href={href} className={className}>
        {children}
      </WithQuery>
    </Suspense>
  );
}
