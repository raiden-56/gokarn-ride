"use client";

import { useState } from "react";
import { ExternalLink, Loader2, MessageCircle, Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { logWhatsAppOpened, sendWhatsAppViaApi } from "@/features/admin/booking-actions";
import { whatsappLink } from "@/features/whatsapp/templates";
import type { RenderedTemplate } from "../types";
import { OpsSelect, useRunAction } from "./kit";

/**
 * Pick a template, edit the rendered text, then open WhatsApp click-to-chat
 * (logged as "link opened" — never as sent) or, when configured, send via the
 * WhatsApp Business Cloud API.
 */
export function WhatsAppComposer({
  bookingId,
  phone,
  templates,
  defaultKey,
  cloudEnabled,
  compact,
}: {
  bookingId: string;
  phone: string | null | undefined;
  templates: RenderedTemplate[];
  defaultKey?: string;
  cloudEnabled: boolean;
  compact?: boolean;
}) {
  const first = templates.find((t) => t.key === defaultKey) ?? templates[0];
  const [key, setKey] = useState(first?.key ?? "");
  const [text, setText] = useState(first?.body ?? "");
  const { pending, run } = useRunAction();
  const [opening, setOpening] = useState(false);

  if (templates.length === 0) return <p className="text-sm text-muted-foreground">No active WhatsApp templates. Add them under Site content.</p>;

  return (
    <div className="space-y-3">
      {templates.length > 1 && (
        <OpsSelect
          value={key}
          ariaLabel="Message template"
          onValueChange={(k) => {
            setKey(k);
            setText(templates.find((t) => t.key === k)?.body ?? "");
          }}
          options={templates.map((t) => ({ value: t.key, label: t.name }))}
        />
      )}
      <Textarea value={text} onChange={(e) => setText(e.target.value)} rows={compact ? 6 : 9} className="font-mono text-xs leading-relaxed" />
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          size="sm"
          disabled={!phone || opening || !text.trim()}
          onClick={async () => {
            window.open(whatsappLink(phone, text), "_blank", "noopener,noreferrer");
            setOpening(true);
            const res = await logWhatsAppOpened(bookingId, key, text);
            setOpening(false);
            if (res.ok) toast.message("WhatsApp opened — logged as “link opened”, not as sent.");
            else toast.error(res.error);
          }}
        >
          {opening ? <Loader2 className="size-3.5 animate-spin" /> : <MessageCircle className="size-3.5" />} Open in WhatsApp
          <ExternalLink className="size-3 opacity-60" />
        </Button>
        {cloudEnabled && (
          <Button type="button" size="sm" variant="outline" disabled={!phone || pending || !text.trim()} onClick={() => run(() => sendWhatsAppViaApi(bookingId, key, text))}>
            {pending ? <Loader2 className="size-3.5 animate-spin" /> : <Send className="size-3.5" />} Send via API
          </Button>
        )}
      </div>
      <p className="text-xs text-muted-foreground">Opens WhatsApp — not marked as sent. Check the chat and record anything important as a note.</p>
    </div>
  );
}
