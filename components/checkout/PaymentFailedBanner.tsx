"use client";

/**
 * PaymentFailedBanner
 * Shown when the gateway returns a failure / the customer aborts.
 * Dismissible. Zero cart loss — items remain untouched.
 */

import React, { useState } from "react";

interface Props {
  show: boolean;
  onRetry: () => void;
}

export const PaymentFailedBanner: React.FC<Props> = ({ show, onRetry }) => {
  const [dismissed, setDismissed] = useState(false);

  if (!show || dismissed) return null;

  return (
    <div
      className="flex items-start gap-4 px-5 py-4 rounded-2xl mb-6"
      style={{
        background: "rgba(248,113,113,0.08)",
        border: "1px solid rgba(248,113,113,0.35)",
      }}
      role="alert"
      aria-live="assertive"
    >
      {/* Icon */}
      <div
        className="h-9 w-9 rounded-full flex items-center justify-center shrink-0 font-black text-sm"
        style={{
          background: "rgba(248,113,113,0.15)",
          color: "var(--brand-error)",
        }}
        aria-hidden="true"
      >
        !
      </div>

      {/* Text */}
      <div className="flex-1 min-w-0">
        <p
          className="font-heading font-bold text-sm"
          style={{ color: "var(--brand-error)" }}
        >
          Payment Failed
        </p>
        <p
          className="text-sm mt-0.5 leading-relaxed"
          style={{ color: "var(--brand-on-surface)" }}
        >
          Payment was not completed. Your items are saved — tap below to try
          another payment method.
        </p>
        <button
          type="button"
          onClick={onRetry}
          className="mt-3 px-4 py-2 rounded-lg text-sm font-bold transition-opacity hover:opacity-80"
          style={{
            background: "rgba(248,113,113,0.15)",
            color: "var(--brand-error)",
          }}
        >
          Retry Payment
        </button>
      </div>

      {/* Dismiss */}
      <button
        type="button"
        onClick={() => setDismissed(true)}
        aria-label="Dismiss payment error"
        className="h-7 w-7 rounded-full flex items-center justify-center transition-colors hover:bg-[var(--brand-surface-high)] shrink-0"
        style={{ color: "var(--brand-secondary-text)" }}
      >
        ×
      </button>
    </div>
  );
};
