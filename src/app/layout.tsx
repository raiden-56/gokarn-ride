import type { Metadata, Viewport } from "next";
import { Fraunces, Manrope, Geist_Mono } from "next/font/google";
import { ThemeProvider } from "next-themes";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { RegisterServiceWorker } from "@/features/pwa/register-sw";
import { siteUrl } from "@/lib/env";
import "./globals.css";

const fraunces = Fraunces({ variable: "--font-fraunces", subsets: ["latin"], axes: ["opsz", "SOFT"], display: "swap" });
const manrope = Manrope({ variable: "--font-manrope", subsets: ["latin"], display: "swap" });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"], display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "Gokarna Ride — Scooter rental in Gokarna, Karnataka",
    template: "%s · Gokarna Ride",
  },
  description:
    "Rent a well-maintained scooter or motorcycle in Gokarna. Instant transparent quotes, shop pickup or hotel delivery, and local guides to Om Beach, Kudle, Half Moon, Paradise Beach and more.",
  applicationName: "Gokarna Ride",
  keywords: ["Gokarna scooter rental", "bike rent Gokarna", "Om Beach scooter", "Gokarna two wheeler rental", "Kudle beach bike hire"],
  openGraph: {
    type: "website",
    locale: "en_IN",
    siteName: "Gokarna Ride",
    url: siteUrl,
  },
  twitter: { card: "summary_large_image" },
  appleWebApp: { capable: true, title: "Gokarna Ride", statusBarStyle: "default" },
  formatDetection: { telephone: true },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f6f3eb" },
    { media: "(prefers-color-scheme: dark)", color: "#111714" },
  ],
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-IN" suppressHydrationWarning className={`${fraunces.variable} ${manrope.variable} ${geistMono.variable}`}>
      <body className="min-h-dvh font-sans">
        <ThemeProvider attribute="class" defaultTheme="light" enableSystem={false} disableTransitionOnChange>
          <TooltipProvider>
            {children}
            <Toaster position="top-center" richColors closeButton />
            <RegisterServiceWorker />
          </TooltipProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
