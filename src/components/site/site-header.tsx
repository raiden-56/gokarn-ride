"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Menu, X, ArrowUpRight } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { cn } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";
import { Logo } from "./logo";
import { ThemeToggle } from "./theme-toggle";
import { Magnetic } from "./motion";

export const NAV_LINKS = [
  { href: "/", label: "Home" },
  { href: "/scooters", label: "Rent a Scooter" },
  { href: "/explore", label: "Explore Gokarna" },
  { href: "/how-it-works", label: "How It Works" },
  { href: "/about", label: "About Us" },
  { href: "/contact", label: "Contact" },
  { href: "/my-booking", label: "My Booking" },
];

/** Pages whose first section is a full-bleed dark hero: header starts transparent. */
const OVERLAY_PAGES = ["/", "/explore", "/about"];

export function SiteHeader({ businessName }: { businessName: string }) {
  const pathname = usePathname();
  const [scrolled, setScrolled] = useState(false);
  // The menu remembers the page it was opened on, so navigating closes it.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === pathname;
  const overlay = OVERLAY_PAGES.includes(pathname) || /^\/explore\/[^/]+$/.test(pathname);
  const solid = scrolled || !overlay || open;

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
  }, [open]);

  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));

  return (
    <header
      className={cn(
        "fixed inset-x-0 top-0 z-50 transition-[background,box-shadow,color] duration-500",
        solid ? "bg-background/85 text-foreground shadow-[0_1px_0_var(--border)] backdrop-blur-md" : "bg-transparent text-sand",
      )}
    >
      <div className="container-page flex h-16 items-center justify-between gap-4 lg:h-20">
        <Logo name={businessName} light={!solid} />
        <nav className="hidden items-center gap-1 xl:flex" aria-label="Main">
          {NAV_LINKS.slice(1).map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className={cn(
                "relative rounded-full px-3 py-2 text-sm font-medium transition-colors",
                solid ? "hover:bg-foreground/5" : "hover:bg-white/10",
                isActive(l.href) && (solid ? "text-primary" : "text-gold"),
              )}
            >
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-1.5">
          <ThemeToggle className={cn(!solid && "hover:bg-white/10")} />
          <Magnetic className="hidden sm:inline-block">
            <Link href="/scooters" className={cn(buttonVariants({ size: "lg" }), "h-10 rounded-full px-5", !solid && "bg-sand text-ink hover:bg-sand/90")}>
              Book Now <ArrowUpRight className="size-4" />
            </Link>
          </Magnetic>
          <button
            type="button"
            className="inline-flex size-10 items-center justify-center rounded-full xl:hidden"
            onClick={() => setOpenOn(open ? null : pathname)}
            aria-expanded={open}
            aria-controls="mobile-nav"
            aria-label={open ? "Close menu" : "Open menu"}
          >
            {open ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
        </div>
      </div>
      <AnimatePresence>
        {open && (
          <motion.nav
            id="mobile-nav"
            aria-label="Mobile"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "calc(100dvh - 4rem)" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden bg-background xl:hidden"
          >
            <ul className="container-page flex flex-col gap-1 py-6">
              {NAV_LINKS.map((l, i) => (
                <motion.li key={l.href} initial={{ opacity: 0, x: -16 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.05 * i + 0.1 }}>
                  <Link
                    href={l.href}
                    className={cn(
                      "flex items-center justify-between border-b py-4 font-display text-3xl",
                      isActive(l.href) ? "text-primary" : "text-foreground",
                    )}
                  >
                    {l.label}
                    <ArrowUpRight className="size-5 opacity-40" />
                  </Link>
                </motion.li>
              ))}
              <li className="pt-6">
                <Link href="/scooters" className={cn(buttonVariants({ size: "lg" }), "h-12 w-full rounded-full text-base")}>
                  Book your scooter
                </Link>
              </li>
            </ul>
          </motion.nav>
        )}
      </AnimatePresence>
    </header>
  );
}
