"use client";

/**
 * A small, non-blocking notice that we use cookies and analytics. It is a notice only: it does not gate the Meta
 * Pixel or visit tracking. Dismissed once, it stays dismissed (remembered in localStorage). Never shown on staff
 * portals, and lifted above the cart bar so it never covers it.
 */

import React, { useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { PORTAL_PREFIXES } from "@/lib/roles";
import { cartBarHidden } from "@/lib/cart-bar";
import { useCart } from "@/lib/cart-store";

export const TRACKING_NOTICE_KEY = "df-tracking-notice-ok";

let memory = false;
const listeners = new Set<() => void>();
function subscribe(l: () => void) {
  listeners.add(l);
  return () => void listeners.delete(l);
}
function readDismissed(): boolean {
  if (memory) return true;
  try {
    return localStorage.getItem(TRACKING_NOTICE_KEY) === "1";
  } catch {
    return false;
  }
}

export const TrackingNotice: React.FC = () => {
  const pathname = usePathname() ?? "";
  const { itemCount } = useCart();
  // The server render (and the first client render) says "already dismissed", so a returning visitor never sees a flash
  const dismissed = useSyncExternalStore(subscribe, readDismissed, () => true);
  const show = !dismissed;

  const inPortal = PORTAL_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  if (!show || inPortal) return null;

  // Same rule as the cart bar: when it is showing, sit above it (it is ~4.5rem tall, 1.25-1.5rem off the bottom)
  const aboveCart = itemCount > 0 && !cartBarHidden(pathname);

  const dismiss = () => {
    try {
      localStorage.setItem(TRACKING_NOTICE_KEY, "1");
    } catch {
      /* private mode: closes for this visit only */
    }
    memory = true;
    listeners.forEach((l) => l());
  };

  return (
    <div
      role="region"
      aria-label="Cookies and analytics notice"
      data-testid="tracking-notice"
      className={`fixed left-1/2 -translate-x-1/2 z-30 w-[calc(100%-1.5rem)] sm:w-[calc(100%-2rem)] max-w-2xl ${aboveCart ? "bottom-28" : "bottom-3 sm:bottom-4"}`}>
      <div
        className="flex items-center gap-3 rounded-2xl px-4 py-3 shadow-lg"
        style={{ background: "var(--brand-surface)", border: "1px solid var(--glass-border)", color: "var(--brand-on-surface)" }}>
        <p className="flex-1 text-xs sm:text-sm leading-snug" style={{ color: "var(--brand-secondary-text)" }}>
          We use cookies and analytics to run the site and measure our ads.{" "}
          <Link href="/privacy-policy" className="font-semibold underline underline-offset-2" style={{ color: "var(--brand-on-surface)" }}>
            Privacy
          </Link>
        </p>
        <button
          type="button"
          onClick={dismiss}
          className="h-9 shrink-0 rounded-xl px-4 font-heading font-bold text-sm"
          style={{ background: "var(--brand-primary)", color: "var(--brand-on-primary)" }}>
          OK
        </button>
      </div>
    </div>
  );
};
