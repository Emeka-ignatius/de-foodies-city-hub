"use client";

import { useEffect, useSyncExternalStore } from "react";
import type { SiteStatus } from "./branch-pause";

/**
 * What the kitchen is doing right now (open, cooking later, or not taking orders), for the parts of the site that
 * live in the browser: the cart and checkout. One shared copy, fetched at most every few seconds however many
 * components ask, and refreshed every minute while the page is open.
 */

let current: SiteStatus | null = null;
let lastFetch = 0;
let inflight: Promise<void> | null = null;
const listeners = new Set<() => void>();

export function refreshSiteStatus(maxAgeMs = 15_000): Promise<void> {
  if (inflight) return inflight;
  if (Date.now() - lastFetch < maxAgeMs) return Promise.resolve();
  inflight = fetch("/api/site-status", { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : null))
    .then((j) => {
      if (j && (j.kind === "open" || j.kind === "later" || j.kind === "stopped")) {
        current = j as SiteStatus;
        lastFetch = Date.now();
        listeners.forEach((l) => l());
      }
    })
    .catch(() => {
      /* offline or a hiccup: keep what we know */
    })
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};

/** The latest status. `initial` (from the server render) is used until the first answer arrives. */
export function useSiteStatus(initial?: SiteStatus | null): SiteStatus | null {
  const live = useSyncExternalStore(subscribe, () => current, () => null);
  useEffect(() => {
    void refreshSiteStatus();
    const t = setInterval(() => void refreshSiteStatus(45_000), 60_000);
    return () => clearInterval(t);
  }, []);
  return live ?? initial ?? null;
}
