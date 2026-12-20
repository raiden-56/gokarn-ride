"use client";

import { useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { Check, Copy } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { WA_STORAGE_PREFIX } from "./wizard-model";


const noopSubscribe = () => () => {};

/** Big copyable reference + WhatsApp hand-off. Opening WhatsApp is never treated as "sent". */
export function RequestedActions({ reference, fallbackWhatsappUrl }: { reference: string; fallbackWhatsappUrl: string | null }) {
  const [copied, setCopied] = useState(false);
  // Prefilled message saved by the wizard; falls back to a server-built link.
  const stored = useSyncExternalStore(
    noopSubscribe,
    () => {
      try {
        return sessionStorage.getItem(`${WA_STORAGE_PREFIX}${reference}`);
      } catch {
        return null;
      }
    },
    () => null,
  );
  const waUrl = stored && stored.startsWith("https://wa.me/") ? stored : fallbackWhatsappUrl;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(reference);
      setCopied(true);
      toast.success("Booking reference copied");
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Couldn't copy — please note the reference down.");
    }
  };

  return (
    <div>
      <p className="text-sm text-muted-foreground">Your booking reference</p>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <p className="font-mono text-[clamp(1.8rem,7vw,2.8rem)] leading-none font-semibold tracking-wider text-primary select-all">{reference}</p>
        <button
          type="button"
          onClick={copy}
          className={cn(buttonVariants({ variant: "outline" }), "h-10 rounded-full px-4")}
          aria-label={copied ? "Reference copied" : "Copy booking reference"}
        >
          {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <p className="mt-3 text-sm text-muted-foreground">Keep this reference — you&apos;ll need it with your mobile number to track or change your booking.</p>

      {waUrl && (
        <div className="mt-7 border-t border-dashed pt-6">
          <a
            href={waUrl}
            target="_blank"
            rel="noreferrer"
            className={cn(buttonVariants({ size: "lg" }), "h-13 w-full rounded-full bg-[#1f9e55] px-6 text-base text-white hover:bg-[#1a8a4a] sm:w-auto")}
          >
            <svg viewBox="0 0 24 24" className="size-5" fill="currentColor" aria-hidden>
              <path d="M17.5 14.4c-.3-.1-1.8-.9-2-1-.3-.1-.5-.1-.7.1-.2.3-.8 1-.9 1.2-.2.2-.3.2-.6.1-.3-.1-1.3-.5-2.4-1.5-.9-.8-1.5-1.8-1.7-2.1-.2-.3 0-.5.1-.6l.4-.5c.1-.2.2-.3.3-.5.1-.2 0-.4 0-.5l-.9-2.2c-.2-.6-.5-.5-.7-.5h-.6c-.2 0-.5.1-.8.4-.3.3-1 1-1 2.5s1.1 2.9 1.2 3.1c.1.2 2.1 3.2 5.1 4.5.7.3 1.3.5 1.7.6.7.2 1.4.2 1.9.1.6-.1 1.8-.7 2-1.4.2-.7.2-1.3.2-1.4-.1-.1-.3-.2-.6-.4zM12 21.8c-1.8 0-3.5-.5-5-1.4l-.4-.2-3.7 1 1-3.6-.2-.4a9.8 9.8 0 1 1 8.3 4.6zm8.4-18.2A11.8 11.8 0 0 0 1.8 17.9L.1 24l6.3-1.6A11.8 11.8 0 0 0 24 12c0-3.2-1.2-6.1-3.6-8.4z" />
            </svg>
            Send booking details on WhatsApp
          </a>
          <p className="mt-3 text-xs text-muted-foreground">
            Opens WhatsApp with your request details filled in — you choose whether to send it. It helps us respond faster but does not confirm the booking.
          </p>
        </div>
      )}
    </div>
  );
}
