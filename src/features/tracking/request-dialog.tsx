"use client";

import { useState, useTransition } from "react";
import { CalendarPlus, Loader2, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { submitEnquiry } from "@/features/booking/actions";

/** Cancellation / extension request. Sends an enquiry for the team — it never changes the booking by itself. */
export function RequestDialog({
  kind,
  reference,
  name,
  phone,
  policy,
  currentReturn,
}: {
  kind: "cancellation" | "extension";
  reference: string;
  name: string;
  phone: string;
  policy?: string;
  currentReturn?: string;
}) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [message, setMessage] = useState("");
  const [newDate, setNewDate] = useState("");
  const [newTime, setNewTime] = useState("");
  const isCancel = kind === "cancellation";

  function submit() {
    const details = isCancel
      ? message
      : [`Requested new return: ${newDate || "?"} ${newTime}`.trim(), message].filter(Boolean).join("\n");
    if (!isCancel && !newDate) {
      toast.error("Choose the new return date.");
      return;
    }
    start(async () => {
      const res = await submitEnquiry({
        type: kind,
        name: name || "Customer",
        phone,
        reference,
        subject: `${isCancel ? "Cancellation" : "Extension"} request · ${reference}`,
        message: details.length >= 5 ? details : `${isCancel ? "Please cancel" : "Please extend"} booking ${reference}.`,
      });
      if (res.ok) {
        toast.success(isCancel ? "Cancellation request sent. We'll confirm on WhatsApp or by phone." : "Extension request sent. We'll check availability and confirm the price.");
        setOpen(false);
        setMessage("");
      } else {
        toast.error(res.error);
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          <Button variant={isCancel ? "destructive" : "outline"} className="h-11 rounded-full px-5">
            {isCancel ? <XCircle className="size-4" /> : <CalendarPlus className="size-4" />}
            {isCancel ? "Request cancellation" : "Request extension"}
          </Button>
        }
      />
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display text-xl">{isCancel ? "Request a cancellation" : "Request an extension"}</DialogTitle>
          <DialogDescription>
            {isCancel
              ? `This sends a cancellation request for ${reference} to our team. Your booking stays active until we confirm the cancellation.`
              : `Tell us how long you'd like to keep the vehicle. Extensions depend on availability and are priced at the rates for the extra time.`}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          {!isCancel && (
            <>
              {currentReturn && <p className="text-sm text-muted-foreground">Current return: <span className="font-medium text-foreground">{currentReturn}</span></p>}
              <div className="grid grid-cols-[1.4fr_1fr] gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor={`ext-date-${reference}`}>New return date</Label>
                  <Input id={`ext-date-${reference}`} type="date" value={newDate} onChange={(e) => setNewDate(e.target.value)} className="h-10" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor={`ext-time-${reference}`}>Time</Label>
                  <Input id={`ext-time-${reference}`} type="time" value={newTime} onChange={(e) => setNewTime(e.target.value)} className="h-10" />
                </div>
              </div>
            </>
          )}
          <div className="space-y-1.5">
            <Label htmlFor={`req-msg-${kind}`}>{isCancel ? "Reason (optional)" : "Anything else? (optional)"}</Label>
            <Textarea id={`req-msg-${kind}`} value={message} onChange={(e) => setMessage(e.target.value)} rows={3} maxLength={1500} />
          </div>
          {isCancel && policy && (
            <p className="max-h-32 overflow-y-auto rounded-lg bg-muted px-3 py-2 text-xs whitespace-pre-line text-muted-foreground" data-lenis-prevent>
              {policy}
            </p>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)} disabled={pending}>{isCancel ? "Keep my booking" : "Not now"}</Button>
          <Button onClick={submit} disabled={pending} variant={isCancel ? "destructive" : "default"}>
            {pending && <Loader2 className="size-4 animate-spin" />} Send request
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
