"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCart } from "@/lib/cart-store";
import { cartBarHidden } from "@/lib/cart-bar";

/**
 * FloatingCartBanner — A sleek, glassmorphic floating banner near the bottom of the viewport
 * when items are in the cart. Replaces fixed full-width bottom bars with a modern floating pill design.
 */
export const FloatingCartBanner: React.FC = () => {
  const { itemCount, subtotal, isOpen, openCart } = useCart();
  const pathname = usePathname();

  // Hide on checkout and the sign-in pages (it would cover their buttons), when the cart drawer is open, or if the cart is empty
  const isVisible = itemCount > 0 && !isOpen && !cartBarHidden(pathname);

  return (
    <div
      className={`
        fixed bottom-5 sm:bottom-6 left-1/2 -translate-x-1/2 z-40
        w-[calc(100%-1.5rem)] sm:w-[calc(100%-2rem)] max-w-2xl
        transition-all duration-500 cubic-bezier(0.16, 1, 0.3, 1)
        ${
          isVisible
            ? "translate-y-0 opacity-100 pointer-events-auto scale-100"
            : "translate-y-24 opacity-0 pointer-events-none scale-95"
        }
      `}
      aria-live="polite"
    >
      <div
        className="
          theme-maroon flex items-center justify-between gap-3 sm:gap-4
          p-2.5 sm:p-3 pl-4 sm:pl-5 rounded-2xl sm:rounded-full
          backdrop-blur-2xl transition-all duration-300
          hover:border-[var(--brand-primary)]/50 hover:shadow-[0_20px_50px_rgba(89,2,2,0.35),0_0_40px_rgba(242,159,5,0.25)]
        "
        style={{
          background: "rgba(89, 2, 2, 0.96)",
          border: "1px solid rgba(242,159,5, 0.25)",
          boxShadow: "0 16px 40px rgba(89, 2, 2, 0.35), 0 0 30px rgba(242,159,5, 0.18)",
        }}
      >
        {/* ── Left Side: Cart Bag & Summary (Clickable to open Drawer) ── */}
        <button
          type="button"
          onClick={openCart}
          aria-label="View items in order drawer"
          className="
            flex items-center gap-3 sm:gap-4 min-w-0 text-left group/bag
            focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-primary)] rounded-xl
          "
        >
          {/* Glowing Bag Icon */}
          <div
            className="
              w-11 h-11 sm:w-12 sm:h-12 rounded-xl sm:rounded-full flex items-center justify-center shrink-0
              transition-transform duration-300 group-hover/bag:scale-110
            "
            style={{
              background: "rgba(242,159,5, 0.15)",
              border: "1px solid rgba(242,159,5, 0.3)",
              color: "var(--brand-primary)",
            }}
          >
            <svg
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" />
              <line x1="3" y1="6" x2="21" y2="6" />
              <path d="M16 10a4 4 0 0 1-8 0" />
            </svg>
          </div>

          {/* Cart Text Info */}
          <div className="flex flex-col min-w-0">
            <span
              className="text-xs sm:text-sm font-bold uppercase tracking-wider flex items-center gap-1.5 transition-colors group-hover/bag:text-[var(--brand-primary)]"
              style={{ color: "var(--brand-secondary-text)" }}
            >
              <span>{itemCount} {itemCount === 1 ? "Item" : "Items"} in Cart</span>
              <span className="inline-block w-1 h-1 rounded-full bg-[var(--brand-primary)] opacity-70" />
              <span className="text-[11px] underline sm:no-underline sm:group-hover/bag:underline opacity-80">View</span>
            </span>

            <div className="flex items-baseline gap-1 mt-0.5">
              <span
                className="font-heading font-black tabular-nums text-xl sm:text-2xl leading-none truncate"
                style={{ color: "var(--brand-on-surface)" }}
              >
                ₦{subtotal.toLocaleString()}
              </span>
            </div>
          </div>
        </button>

        {/* ── Right Side: Checkout CTA Button ── */}
        <Link
          href="/checkout"
          className="
            inline-flex items-center justify-center gap-2 px-6 sm:px-8 py-3 sm:py-3.5
            rounded-xl sm:rounded-full font-bold text-sm sm:text-base shrink-0
            transition-all duration-200 hover:scale-[1.04] hover:opacity-95 active:scale-95
            focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[var(--brand-primary)]
          "
          style={{
            background: "var(--brand-primary)",
            color: "var(--brand-on-primary)",
            boxShadow: "0 8px 25px rgba(242,159,5, 0.3)",
          }}
        >
          <span>Checkout</span>
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M5 12h14" />
            <path d="m12 5 7 7-7 7" />
          </svg>
        </Link>
      </div>
    </div>
  );
};
