"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Camera, CameraOff, Loader2, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { findPassByReference } from "./actions";
import { tokenFromScan } from "./verdict";

interface DetectedCode {
  rawValue: string;
}
interface BarcodeDetectorLike {
  detect(source: CanvasImageSource): Promise<DetectedCode[]>;
}
type BarcodeDetectorCtor = new (opts: { formats: string[] }) => BarcodeDetectorLike;

/**
 * Camera scanner for rental passes. Uses the browser's BarcodeDetector where it exists
 * (Chrome / Android) and falls back to decoding frames with jsQR (iPhone Safari etc.).
 */
export function PassScanner() {
  const router = useRouter();
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [scanning, setScanning] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [reference, setReference] = useState("");
  const [refError, setRefError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function stop() {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setScanning(false);
  }

  useEffect(() => stop, []);

  useEffect(() => {
    if (!scanning) return;
    const video = videoRef.current;
    if (!video) return;
    let cancelled = false;
    let raf = 0;
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    const Detector = (window as unknown as { BarcodeDetector?: BarcodeDetectorCtor }).BarcodeDetector;
    const detector = Detector ? new Detector({ formats: ["qr_code"] }) : null;
    let jsQR: typeof import("jsqr").default | null = null;
    if (!detector) void import("jsqr").then((m) => (jsQR = m.default));

    const handle = (raw: string) => {
      const token = tokenFromScan(raw);
      if (!token) {
        setMessage("That QR code isn't a rental pass. Try again, or enter the booking reference below.");
        return false;
      }
      cancelled = true;
      stop();
      router.push(`/admin/scan/${token}`);
      return true;
    };

    const tick = async () => {
      if (cancelled) return;
      if (video.readyState >= 2) {
        try {
          if (detector) {
            const codes = await detector.detect(video);
            if (codes[0] && handle(codes[0].rawValue)) return;
          } else if (jsQR && ctx) {
            const w = video.videoWidth;
            const h = video.videoHeight;
            if (w && h) {
              canvas.width = w;
              canvas.height = h;
              ctx.drawImage(video, 0, 0, w, h);
              const img = ctx.getImageData(0, 0, w, h);
              const code = jsQR(img.data, w, h, { inversionAttempts: "dontInvert" });
              if (code?.data && handle(code.data)) return;
            }
          }
        } catch {
          // a frame that can't be decoded is normal; keep scanning
        }
      }
      raf = window.setTimeout(() => requestAnimationFrame(() => void tick()), 180) as unknown as number;
    };
    void tick();
    return () => {
      cancelled = true;
      window.clearTimeout(raf);
    };
  }, [scanning, router]);

  async function startCamera() {
    setMessage(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setMessage("This browser can't open the camera. Scan with your phone's camera app instead, or enter the reference below.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
      streamRef.current = stream;
      const video = videoRef.current;
      if (video) {
        video.srcObject = stream;
        await video.play();
      }
      setScanning(true);
    } catch {
      setMessage("Camera permission was denied or no camera was found. Allow camera access, or enter the reference below.");
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.8fr)]">
      <div className="rounded-xl border bg-card p-4">
        <div className="relative mx-auto aspect-square w-full max-w-md overflow-hidden rounded-lg bg-ink">
          <video ref={videoRef} className="size-full object-cover" muted playsInline aria-label="Camera preview" />
          {!scanning && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center text-sand">
              <Camera className="size-10 text-gold" aria-hidden />
              <p className="text-sm text-sand/80">Point the camera at the customer&apos;s rental pass QR code.</p>
            </div>
          )}
          {scanning && (
            <div className="pointer-events-none absolute inset-[18%] rounded-2xl border-2 border-gold/90 shadow-[0_0_0_9999px_rgb(17_23_20/0.45)]" aria-hidden />
          )}
        </div>
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          {scanning ? (
            <Button variant="outline" onClick={stop}>
              <CameraOff className="size-4" /> Stop camera
            </Button>
          ) : (
            <Button onClick={() => void startCamera()} className="h-11 px-6">
              <Camera className="size-4" /> Start scanning
            </Button>
          )}
        </div>
        {message && (
          <p role="alert" className="mt-3 text-center text-sm text-destructive">
            {message}
          </p>
        )}
      </div>

      <div className="space-y-4">
        <form
          className="rounded-xl border bg-card p-4"
          onSubmit={(e) => {
            e.preventDefault();
            setRefError(null);
            start(async () => {
              const res = await findPassByReference({ reference });
              if (res.ok) router.push(res.data.href);
              else setRefError(res.fieldErrors?.reference ?? res.error);
            });
          }}
        >
          <Label htmlFor="scan-ref" className="text-sm font-semibold">
            Or enter the booking reference
          </Label>
          <div className="mt-2 flex gap-2">
            <Input
              id="scan-ref"
              value={reference}
              onChange={(e) => {
                setReference(e.target.value.toUpperCase());
                setRefError(null);
              }}
              placeholder="GK2612-AB3CD"
              autoComplete="off"
              autoCapitalize="characters"
              className="h-10 font-mono tracking-wider uppercase"
              aria-invalid={!!refError}
              aria-describedby={refError ? "scan-ref-err" : undefined}
            />
            <Button type="submit" disabled={pending || !reference.trim()} className="h-10">
              {pending ? <Loader2 className="size-4 animate-spin" /> : <Search className="size-4" />} Find
            </Button>
          </div>
          {refError && (
            <p id="scan-ref-err" className="mt-2 text-xs text-destructive">
              {refError}
            </p>
          )}
        </form>
        <div className="rounded-xl border bg-muted/40 p-4 text-sm text-muted-foreground">
          <p className="font-medium text-foreground">Tip</p>
          <p className="mt-1">
            Your phone&apos;s own camera app works too: scan the pass and tap the link. It opens the check-in screen here, as long as you&apos;re
            signed in to the admin on that phone.
          </p>
        </div>
      </div>
    </div>
  );
}
