"use client";

/**
 * PaymentPanel
 * Right column — payment method display + totals + primary Pay CTA.
 * Paystack collects the payment details in its own window, so nothing card-related is shown or kept here.
 */

import React from "react";
import Link from "next/link";
import { TAX_RATE as TAX_RATE_DEFAULT } from "@/constants/pricing";
import { PrepTimeNote } from "@/components/PrepTimeNote";

interface Props {
  subtotal: number;
  /** Flat delivery fee in Naira — 0 for Pickup/Dine-in */
  deliveryFee: number;
  /** Takeaway packs (0 for dine-in) */
  packFee?: number;
  /** Taken off the food by a promo code */
  discount?: number;
  /** The promo code field, shown above the totals */
  promoField?: React.ReactNode;
  /** Delivery chosen but the address hasn't been searched yet, so there's no fee to show */
  deliveryPending?: boolean;
  /** Tax rate — default 7.5% VAT */
  taxRate?: number;
  isProcessing: boolean;
  disabled: boolean;
  onPay: () => void;
}


const money = (n: number) => `₦${n.toLocaleString("en-NG", { maximumFractionDigits: 2 })}`;

export const PaymentPanel: React.FC<Props> = ({
  subtotal,
  deliveryFee,
  packFee = 0,
  discount = 0,
  promoField,
  deliveryPending,
  taxRate = TAX_RATE_DEFAULT,
  isProcessing,
  disabled,
  onPay,
}) => {
  // Same rounding as the server (to the kobo), so the total shown is exactly what Paystack charges.
  const taxes = Math.round((subtotal - discount) * taxRate * 100) / 100;
  const total = subtotal - discount + packFee + taxes + deliveryFee;

  return (
    <div
      className="rounded-2xl p-5"
      style={{
        background: "var(--brand-surface)",
        border: "1px solid var(--glass-border)",
      }}
    >
      {/* How they'll pay: the truth, no saved card. Paystack's own window collects the details; we never see them. */}
      <div className="flex items-start gap-3 mb-5 pb-4" style={{ borderBottom: "1px solid var(--glass-border)" }}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mt-0.5 shrink-0" style={{ color: "var(--brand-primary)" }} aria-hidden="true">
          <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
          <path d="M7 11V7a5 5 0 0 1 10 0v4" />
        </svg>
        <div>
          <h3 className="font-heading font-bold text-sm" style={{ color: "var(--brand-on-surface)" }}>
            Secure payment with Paystack
          </h3>
          <p className="text-xs mt-0.5 leading-relaxed" style={{ color: "var(--brand-secondary-text)" }}>
            Card, bank transfer or USSD. You enter your details in Paystack&apos;s window; we never see or store your card.
          </p>
        </div>
      </div>

      {promoField}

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
            {money(subtotal)}
          </span>
        </div>

        {discount > 0 && (
          <div className="flex items-center justify-between">
            <span className="text-sm" style={{ color: "var(--brand-secondary-text)" }}>
              Discount
            </span>
            <span className="text-sm font-bold tabular-nums" style={{ color: "var(--brand-success)" }}>
              −{money(discount)}
            </span>
          </div>
        )}

        {packFee > 0 && (
          <div className="flex items-center justify-between">
            <span className="text-sm" style={{ color: "var(--brand-secondary-text)" }}>
              Takeaway packs
            </span>
            <span className="text-sm font-bold tabular-nums" style={{ color: "var(--brand-on-surface)" }}>
              {money(packFee)}
            </span>
          </div>
        )}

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
            {money(taxes)}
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
            {deliveryPending ? (
              <span style={{ color: "var(--brand-secondary-text)" }}>Search your address</span>
            ) : deliveryFee === 0 ? (
              <span style={{ color: "var(--brand-success)" }}>Free</span>
            ) : (
              money(deliveryFee)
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
          {money(total)}
        </span>
      </div>

      {/* The time promise, right before they pay */}
      <PrepTimeNote className="mb-3" />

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
        aria-label={`Pay ${money(total)}`}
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
            Pay {money(total)}
          </>
        )}
      </button>

      <p
        className="text-center text-xs mt-3"
        style={{ color: "var(--brand-secondary-text)" }}
      >
        By clicking Pay, you agree to our{" "}
        <Link href="/terms" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
          Terms and Conditions
        </Link>{" "}
        and{" "}
        <Link href="/privacy-policy" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
          Privacy Policy
        </Link>
        .
      </p>
    </div>
  );
};
