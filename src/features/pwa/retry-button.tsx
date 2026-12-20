"use client";

import { useEffect } from "react";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Reloads the page; also retries automatically when the browser comes back online. */
export function RetryButton() {
  useEffect(() => {
    const onOnline = () => window.location.reload();
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, []);
  return (
    <Button onClick={() => window.location.reload()} className="h-11 rounded-full px-6">
      <RefreshCw className="size-4" /> Try again
    </Button>
  );
}
