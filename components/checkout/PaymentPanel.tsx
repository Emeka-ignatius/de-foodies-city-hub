"use client";

/**
 * PaymentPanel
 * Right column — payment method display + totals + primary Pay CTA.
 * Saved card display is cosmetic for now (gateway handles real auth).
 */

import React from "react";

interface Props {
  subtotal: number;
  /** Flat delivery fee in Naira — 0 for Pickup/Dine-in */
  deliveryFee: number;
  /** Tax rate — default 7.5% VAT */
  taxRate?: number;
  isProcessing: boolean;
  disabled: boolean;
  onPay: () => void;
}

const TAX_RATE_DEFAULT = 0.075;

export const PaymentPanel: React.FC<Props> = ({
  subtotal,
  deliveryFee,
  taxRate = TAX_RATE_DEFAULT,
  isProcessing,
  disabled,
  onPay,
}) => {
  const taxes = Math.round(subtotal * taxRate);
  const total = subtotal + taxes + deliveryFee;

  return (
    <div
      className="rounded-2xl p-5"
      style={{
        background: "var(--brand-surface)",
        border: "1px solid var(--glass-border)",
      }}
    >
      {/* Payment method */}
      <div
        className="flex items-center justify-between mb-4 pb-4"
        style={{ borderBottom: "1px solid var(--glass-border)" }}
      >
        <h3
          className="font-heading font-bold text-sm"
          style={{ color: "var(--brand-on-surface)" }}
        >
          Payment Method
        </h3>
        <button
          type="button"
          className="text-xs font-bold transition-opacity hover:opacity-70"
          style={{ color: "var(--brand-primary)" }}
        >
          Edit
        </button>
      </div>

      {/* Saved card (cosmetic — gateway manages real selection) */}
      <div
        className="flex items-center gap-4 p-4 rounded-xl mb-5"
        style={{
          background: "var(--brand-surface-high)",
          border: "1px solid var(--brand-outline-variant)",
        }}
      >
        {/* Card icon */}
        <div
          className="h-9 w-9 rounded-lg flex items-center justify-center shrink-0"
          style={{ background: "var(--brand-surface-highest)" }}
          aria-hidden="true"
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            style={{ color: "var(--brand-primary)" }}
          >
            <rect x="1" y="4" width="22" height="16" rx="2" ry="2" />
            <line x1="1" y1="10" x2="23" y2="10" />
          </svg>
        </div>

        <div className="flex-1 min-w-0">
          <p
            className="text-sm font-bold"
            style={{ color: "var(--brand-on-surface)" }}
          >
            Mastercard ending in 4242
          </p>
          <p
            className="text-xs mt-0.5"
            style={{ color: "var(--brand-secondary-text)" }}
          >
            Expires 12/25
          </p>
        </div>

        {/* Checkmark */}
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          style={{ color: "var(--brand-primary)" }}
          aria-label="Selected"
        >
          <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
          <polyline points="22 4 12 14.01 9 11.01" />
        </svg>
      </div>

      {/* ── Totals ── */}
      <div className="space-y-3 mb-4">
        <div className="flex items-center justify-between">
          <span
            className="text-sm"
            style={{ color: "var(--brand-secondary-text)" }}
          >
            Subtotal
          </span>
          <span
            className="text-sm font-bold tabular-nums"
            style={{ color: "var(--brand-on-surface)" }}
          >
            ₦{subtotal.toLocaleString()}
          </span>
        </div>

        <div className="flex items-center justify-between">
          <span
            className="text-sm"
            style={{ color: "var(--brand-secondary-text)" }}
          >
            Taxes
          </span>
          <span
            className="text-sm font-bold tabular-nums"
            style={{ color: "var(--brand-on-surface)" }}
          >
            ₦{taxes.toLocaleString()}
          </span>
        </div>

        <div className="flex items-center justify-between">
          <span
            className="text-sm"
            style={{ color: "var(--brand-secondary-text)" }}
          >
            Delivery Fee
          </span>
          <span
            className="text-sm font-bold tabular-nums"
            style={{ color: "var(--brand-on-surface)" }}
          >
            {deliveryFee === 0 ? (
              <span style={{ color: "var(--brand-success)" }}>Free</span>
            ) : (
              `₦${deliveryFee.toLocaleString()}`
            )}
          </span>
        </div>
      </div>

      {/* Total */}
      <div
        className="flex items-center justify-between py-4 mb-5"
        style={{ borderTop: "1px solid var(--brand-outline-variant)" }}
      >
        <span
          className="font-heading font-bold text-xl"
          style={{ color: "var(--brand-on-surface)" }}
        >
          Total
        </span>
        <span
          className="font-heading font-black text-2xl tabular-nums"
          style={{ color: "var(--brand-on-surface)" }}
        >
          ₦{total.toLocaleString()}
        </span>
      </div>

      {/* ── Pay CTA ── */}
      <button
        type="button"
        disabled={disabled || isProcessing}
        onClick={onPay}
        className="
          w-full flex items-center justify-center gap-2.5
          h-14 rounded-xl
          font-heading font-bold text-base
          transition-all duration-200
          hover:opacity-90 active:scale-[0.98]
          disabled:opacity-50 disabled:cursor-not-allowed
          focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-primary)]
        "
        style={{
          background: "var(--brand-primary)",
          color: "var(--brand-on-primary)",
        }}
        aria-label={`Pay ₦${total.toLocaleString()}`}
      >
        {isProcessing ? (
          <>
            {/* Spinner */}
            <svg
              className="animate-spin"
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="M21 12a9 9 0 1 1-6.219-8.56" />
            </svg>
            Processing…
          </>
        ) : (
          <>
            {/* Lock icon */}
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
              <path d="M7 11V7a5 5 0 0 1 10 0v4" />
            </svg>
            Pay ₦{total.toLocaleString()}
          </>
        )}
      </button>

      <p
        className="text-center text-xs mt-3"
        style={{ color: "var(--brand-secondary-text)" }}
      >
        By clicking Pay, you agree to our Terms and Conditions.
      </p>
    </div>
  );
};
