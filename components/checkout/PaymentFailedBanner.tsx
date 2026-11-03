"use client";

/**
 * CheckoutNotice (kept at its original path/name to avoid churn).
 * One banner for everything that can go wrong at checkout, each with its own honest title, message and action.
 * It must never say "Payment Failed" when no payment was attempted, or imply "not charged" when we can't be sure.
 */

import React from "react";

export interface CheckoutNoticeData {
  kind: "error" | "warning";
  title: string;
  message: string;
  actionLabel?: string;
  /** Link shown beside the action, e.g. to check an order's status. */
  linkHref?: string;
  linkLabel?: string;
}

interface Props {
  notice: CheckoutNoticeData | null;
  onAction?: () => void;
  onDismiss: () => void;
}

export const PaymentFailedBanner: React.FC<Props> = ({ notice, onAction, onDismiss }) => {
  if (!notice) return null;

  const warn = notice.kind === "warning";
  const colour = warn ? "#CCC460" : "var(--brand-error)";
  const tint = warn ? "204,196,96" : "248,113,113";

  return (
    <div
      className="flex items-start gap-4 px-5 py-4 rounded-2xl mb-6"
      style={{ background: `rgba(${tint},0.08)`, border: `1px solid rgba(${tint},0.35)` }}
      role="alert"
      aria-live="assertive"
    >
      <div
        className="h-9 w-9 rounded-full flex items-center justify-center shrink-0 font-black text-sm"
        style={{ background: `rgba(${tint},0.15)`, color: colour }}
        aria-hidden="true"
      >
        !
      </div>

      <div className="flex-1 min-w-0">
        <p className="font-heading font-bold text-sm" style={{ color: colour }}>
          {notice.title}
        </p>
        <p className="text-sm mt-0.5 leading-relaxed" style={{ color: "var(--brand-on-surface)" }}>
          {notice.message}
        </p>
        {(notice.actionLabel || notice.linkHref) && (
          <div className="mt-3 flex flex-wrap items-center gap-3">
            {notice.actionLabel && onAction && (
              <button
                type="button"
                onClick={onAction}
                className="px-4 py-2 rounded-lg text-sm font-bold transition-opacity hover:opacity-80"
                style={{ background: `rgba(${tint},0.15)`, color: colour }}
              >
                {notice.actionLabel}
              </button>
            )}
            {notice.linkHref && (
              <a href={notice.linkHref} className="text-sm font-bold underline" style={{ color: colour }}>
                {notice.linkLabel ?? "Learn more"}
              </a>
            )}
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss"
        className="h-7 w-7 rounded-full flex items-center justify-center transition-colors hover:bg-[var(--brand-surface-high)] shrink-0"
        style={{ color: "var(--brand-secondary-text)" }}
      >
        ×
      </button>
    </div>
  );
};
