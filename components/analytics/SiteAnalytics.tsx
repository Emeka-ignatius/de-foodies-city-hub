"use client";

import { useEffect } from "react";
import { Analytics } from "@vercel/analytics/next";
import { toast } from "sonner";
import { PORTAL_PREFIXES } from "@/lib/roles";
import { cleanPageView } from "@/lib/page-view";
import { rememberVisit } from "@/lib/visit-store";

/** Remembers where this visitor came from (for the order they may place) and counts the visit. */
export function SiteAnalytics() {
  useEffect(() => {
    if (PORTAL_PREFIXES.some((p) => window.location.pathname.startsWith(p))) return;
    const { newCode } = rememberVisit();
    if (newCode) toast.success(`Code ${newCode} saved`, { description: "We'll apply it when you check out." });
  }, []);
  // Vercel only serves the script in production; in development it would be blocked by our security policy.
  return process.env.NODE_ENV === "production" ? <Analytics beforeSend={cleanPageView} /> : null;
}
