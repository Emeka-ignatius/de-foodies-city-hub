"use client";

/**
 * CheckoutOrderSummary
 * Left column — read-only recap of every cart line item.
 * Matches CartDrawer line format exactly so there are no surprises.
 */

import React, { useState } from "react";
import Image from "next/image";
import { ICartItem } from "@/lib/types";
import { useCart } from "@/lib/cart-store";

interface Props {
  items: ICartItem[];
}

function LineRow({ item }: { item: ICartItem }) {
  const { updateQty, removeItem } = useCart();
  const isSoldOut = !item.isAvailable;

  return (
    <div
      className="flex items-stretch justify-between gap-4 p-4 sm:p-5 rounded-2xl border border-[var(--glass-border)] transition-all duration-200"
      style={{ background: "var(--brand-surface-high)" }}>
      <div className="flex items-start gap-4 min-w-0 flex-1">
        {/* Thumbnail */}
        <div
          className="relative h-[72px] w-[72px] sm:h-20 sm:w-20 rounded-xl overflow-hidden shrink-0"
          style={{ background: "var(--brand-surface-highest)" }}
          aria-hidden="true">
          {item.imageUrl ? (
            <Image
              src={item.imageUrl}
              alt={item.title}
              fill
              className={`object-cover ${isSoldOut ? "grayscale opacity-60" : ""}`}
              sizes="80px"
            />
          ) : (
            <div
              className="absolute inset-0 flex items-center justify-center text-[10px] uppercase tracking-widest font-bold"
              style={{ color: "var(--brand-secondary-text)" }}>
              img
            </div>
          )}

          {isSoldOut && (
            <div
              className="absolute inset-0 flex items-center justify-center rounded-xl"
              style={{ background: "rgba(0,0,0,0.65)" }}>
              <span
                className="text-[9px] font-black text-center leading-tight uppercase px-1"
                style={{ color: "var(--brand-error)" }}>
                SOLD
                <br />
                OUT
              </span>
            </div>
          )}
        </div>

        {/* Info */}
        <div className="flex flex-col flex-1 min-w-0 gap-1">
          <p
            className="text-base sm:text-lg font-heading font-bold leading-snug"
            style={{ color: "var(--brand-on-surface)" }}>
            {item.title}
          </p>

          {/* Modifiers */}
          {item.selectedModifiers.map((mod) => (
            <p
              key={mod.optionId}
              className="text-xs sm:text-sm leading-relaxed"
              style={{ color: "var(--brand-secondary-text)" }}>
              + {mod.optionName}
            </p>
          ))}

          {/* Dietary tags if unit is set */}
          {item.unit && (
            <div className="mt-1">
              <span
                className="inline-block text-[10px] sm:text-xs font-bold uppercase tracking-wider px-2.5 py-1 rounded-lg"
                style={{
                  background: "var(--brand-surface-highest)",
                  color: "var(--brand-secondary-text)",
                }}>
                {item.unit}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Right Section: Price + Stepper */}
      <div className="flex flex-col items-end justify-between shrink-0 self-stretch gap-3 pl-2">
        <span
          className="text-base sm:text-lg font-heading font-black tabular-nums"
          style={{ color: "var(--brand-on-surface)" }}>
          ₦{item.lineTotal.toLocaleString()}
        </span>

        {isSoldOut ? (
          <div className="flex flex-col items-end gap-1">
            <span
              className="text-[10px] font-black uppercase px-2 py-0.5 rounded"
              style={{
                background: "rgba(239,68,68,0.12)",
                color: "var(--brand-error)",
              }}>
              Sold Out Today
            </span>
            <button
              type="button"
              onClick={() => removeItem(item.cartLineId)}
              className="text-xs font-bold underline transition-colors hover:text-[var(--brand-error)]"
              style={{ color: "var(--brand-secondary-text)" }}
              aria-label={`Remove ${item.title} from order`}>
              Remove
            </button>
          </div>
        ) : (
          /* Quantity stepper matching original UI */
          <div
            className="inline-flex items-center gap-1.5 sm:gap-2 rounded-xl px-2 sm:px-2.5 py-1 sm:py-1.5 shadow-sm"
            style={{
              background: "var(--brand-surface-highest)",
              border: "1px solid var(--glass-border)",
            }}>
            <button
              type="button"
              aria-label={`Decrease ${item.title} quantity`}
              onClick={() => updateQty(item.cartLineId, item.quantity - 1)}
              className="
                h-6 w-6 sm:h-7 sm:w-7 rounded-lg flex items-center justify-center
                font-bold text-base
                transition-colors hover:bg-[var(--brand-outline-variant)] active:scale-95
              "
              style={{ color: "var(--brand-on-surface)" }}>
              −
            </button>
            <span
              className="min-w-[20px] text-center text-sm sm:text-base font-bold tabular-nums"
              style={{ color: "var(--brand-on-surface)" }}
              aria-live="polite">
              {item.quantity}
            </span>
            <button
              type="button"
              aria-label={`Increase ${item.title} quantity`}
              onClick={() => updateQty(item.cartLineId, item.quantity + 1)}
              className="
                h-6 w-6 sm:h-7 sm:w-7 rounded-lg flex items-center justify-center
                font-bold text-base
                transition-colors hover:bg-[var(--brand-outline-variant)] active:scale-95
              "
              style={{ color: "var(--brand-on-surface)" }}>
              +
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export const CheckoutOrderSummary: React.FC<Props> = ({ items }) => {
  const [instructionsOpen, setInstructionsOpen] = useState(false);
  const [instructions, setInstructions] = useState("");

  return (
    <div>
      {/* Section heading */}
      <div className="mb-6">
        <h2
          className="font-heading font-bold text-3xl"
          style={{ color: "var(--brand-on-surface)" }}>
          Order Summary
        </h2>
        <p
          className="text-sm mt-1"
          style={{ color: "var(--brand-secondary-text)" }}>
          Review your items before finalizing.
        </p>
      </div>

      {/* Line items */}
      <div className="space-y-3">
        {items.map((item) => (
          <LineRow key={item.cartLineId} item={item} />
        ))}
      </div>

      {/* Special instructions toggle */}
      <button
        type="button"
        onClick={() => setInstructionsOpen((o) => !o)}
        className="mt-5 flex items-center gap-2 text-sm font-medium transition-colors hover:opacity-80"
        style={{ color: "var(--brand-secondary-text)" }}>
        {/* pencil icon */}
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true">
          <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
          <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
        </svg>
        Add special instructions
      </button>

      {instructionsOpen && (
        <textarea
          rows={3}
          placeholder="E.g. no onions, extra sauce on the side…"
          value={instructions}
          onChange={(e) => setInstructions(e.target.value)}
          className="mt-3 w-full px-4 py-3 rounded-xl text-sm resize-none outline-none transition-colors"
          style={{
            background: "var(--brand-surface-high)",
            border: "1px solid var(--brand-outline-variant)",
            color: "var(--brand-on-surface)",
          }}
          onFocus={(e) =>
            (e.currentTarget.style.borderColor = "var(--brand-primary)")
          }
          onBlur={(e) =>
            (e.currentTarget.style.borderColor = "var(--brand-outline-variant)")
          }
        />
      )}
    </div>
  );
};
