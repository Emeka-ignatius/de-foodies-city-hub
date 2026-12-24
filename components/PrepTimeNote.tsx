"use client";

import { PREP_LINE, PREP_RANGE } from "@/lib/prep-time";
import type { SiteStatus } from "@/lib/branch-pause";
import { useSiteStatus } from "@/lib/site-status-client";

const CLOCK = (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0">
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v5l3 2" />
  </svg>
);

/**
 * The "cooked fresh, ready in 45–60 mins" line. One component so the menu, cart and checkout always say the same
 * thing in the same words (the numbers live in lib/prep-time.ts). When the kitchen isn't cooking right now it says
 * when cooking starts instead, so the promise is never wrong. When no orders are being taken it says nothing: the
 * closed notice already does.
 * - strip: slim full-width band on the menu page
 * - paper: inside the phone cart ticket (dark ink on paper)
 * - note: inside the dark desktop cart and the checkout card (uses the theme colours)
 */
export function PrepTimeNote({ variant = "note", className = "", status: given }: { variant?: "strip" | "paper" | "note"; className?: string; status?: SiteStatus | null }) {
  const status = useSiteStatus(given); // the live answer, or the server's until it arrives
  if (status?.kind === "stopped") return null;
  const text = status?.kind === "later" ? `We start cooking ${status.atText} · ready about ${PREP_RANGE} later` : PREP_LINE;

  if (variant === "paper") {
    return (
      <p data-testid="prep-time" className={`flex items-center gap-1.5 text-[11px] font-bold ${className}`} style={{ color: "#5B4A2E" }}>
        {CLOCK}
        {text}
      </p>
    );
  }
  if (variant === "strip") {
    return (
      <p
        data-testid="prep-time"
        className={`mx-5 lg:mx-8 mt-4 flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-semibold ${className}`}
        style={{ background: "var(--brand-surface-high)", color: "var(--brand-on-surface)" }}>
        <span style={{ color: "var(--brand-primary)" }}>{CLOCK}</span>
        {text}
      </p>
    );
  }
  return (
    <p data-testid="prep-time" className={`flex items-center gap-1.5 text-xs font-semibold ${className}`} style={{ color: "var(--brand-secondary-text)" }}>
      <span style={{ color: "var(--brand-primary)" }}>{CLOCK}</span>
      {text}
    </p>
  );
}
