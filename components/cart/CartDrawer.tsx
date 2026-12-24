"use client";

/**
 * Screen 03 — Cart Drawer
 * Right-side panel. Shows all cart lines, qty stepper per line,
 * sold-out inline state, subtotal + total + "Go to Checkout" CTA.
 */

import React from "react";
import { cartTotals } from "@/lib/cart-totals";
import { CartDelivery } from "@/components/cart/CartDelivery";
import { PrepTimeNote } from "@/components/PrepTimeNote";
import { useSiteStatus } from "@/lib/site-status-client";
import { statusCopy } from "@/lib/branch-pause";
import Image from "next/image";
import Link from "next/link";
import { useCart } from "@/lib/cart-store";
import { ICartItem } from "@/lib/types";

// ─── Cart Line Row ─────────────────────────────────────────────
const CartLineRow: React.FC<{ item: ICartItem }> = ({ item }) => {
  const { removeItem, updateQty } = useCart();
  const isSoldOut = !item.isAvailable;

  return (
    <div
      className={`
        flex gap-4 p-4 rounded-xl
        border border-[var(--glass-border)]
        transition-opacity duration-200
        ${isSoldOut ? "opacity-60" : ""}
      `}
      style={{ background: "var(--brand-surface-high)" }}
      aria-label={`${item.title}${isSoldOut ? " — sold out" : ""}`}>
      {/* Thumbnail */}
      <div
        className="relative h-[72px] w-[72px] rounded-lg overflow-hidden shrink-0"
        style={{ background: "var(--brand-surface-highest)" }}
        aria-hidden="true">
        {item.imageUrl ? (
          <Image
            src={item.imageUrl}
            alt={item.title}
            fill
            className={`object-cover ${isSoldOut ? "grayscale" : ""}`}
            sizes="72px"
          />
        ) : (
          <div
            className="absolute inset-0 flex items-center justify-center text-[10px] uppercase tracking-widest font-bold"
            style={{ color: "var(--brand-secondary-text)" }}>
            img
          </div>
        )}

        {/* Sold Out overlay on thumb */}
        {isSoldOut && (
          <div
            className="absolute inset-0 flex items-center justify-center rounded-lg"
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

      {/* Details */}
      <div className="flex flex-col flex-1 min-w-0 gap-1">
        {/* Title + price row */}
        <div className="flex items-start justify-between gap-2">
          <p
            className="text-sm font-bold leading-snug"
            style={{ color: "var(--brand-on-surface)" }}>
            {item.quantity > 1 && !isSoldOut
              ? `${item.quantity}× ${item.title}`
              : item.title}
          </p>
          <span
            className="text-sm font-bold tabular-nums shrink-0"
            style={{ color: "var(--brand-on-surface)" }}>
            ₦{item.lineTotal.toLocaleString()}
          </span>
        </div>

        {/* Selected modifiers */}
        {item.selectedModifiers.map((mod) => (
          <p
            key={mod.optionId}
            className="text-xs leading-snug"
            style={{ color: "var(--brand-secondary-text)" }}>
            + {mod.optionName}
          </p>
        ))}

        {/* Sold-out state */}
        {isSoldOut ? (
          <div className="mt-2 flex items-center gap-3">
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
              className="text-[10px] font-bold underline transition-colors hover:text-[var(--brand-error)]"
              style={{ color: "var(--brand-secondary-text)" }}
              aria-label={`Remove ${item.title} from cart`}>
              Remove
            </button>
          </div>
        ) : (
          /* Quantity stepper */
          <div className="mt-2 flex items-center gap-1.5">
            <div
              className="inline-flex items-center gap-2 rounded-lg px-2 py-1"
              style={{ background: "var(--brand-surface-highest)" }}>
              <button
                type="button"
                aria-label={`Decrease ${item.title} quantity`}
                onClick={() => updateQty(item.cartLineId, item.quantity - 1)}
                className="
                  h-6 w-6 rounded-md flex items-center justify-center
                  font-bold text-base
                  transition-colors hover:bg-[var(--brand-outline-variant)]
                "
                style={{ color: "var(--brand-on-surface)" }}>
                −
              </button>
              <span
                className="min-w-[20px] text-center text-sm font-bold tabular-nums"
                style={{ color: "var(--brand-on-surface)" }}
                aria-live="polite">
                {item.quantity}
              </span>
              <button
                type="button"
                aria-label={`Increase ${item.title} quantity`}
                onClick={() => updateQty(item.cartLineId, item.quantity + 1)}
                className="
                  h-6 w-6 rounded-md flex items-center justify-center
                  font-bold text-base
                  transition-colors hover:bg-[var(--brand-outline-variant)]
                "
                style={{ color: "var(--brand-on-surface)" }}>
                +
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

// ─── Empty State ───────────────────────────────────────────────
const CartEmpty: React.FC<{ onClose: () => void }> = ({ onClose }) => (
  <div className="flex flex-col items-center justify-center flex-1 gap-5 px-8 text-center">
    {/* Empty cart icon */}
    <div
      className="h-20 w-20 rounded-full flex items-center justify-center"
      style={{ background: "var(--brand-surface-high)" }}
      aria-hidden="true">
      <svg
        width="32"
        height="32"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        style={{ color: "var(--brand-secondary-text)" }}>
        <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" />
        <line x1="3" y1="6" x2="21" y2="6" />
        <path d="M16 10a4 4 0 0 1-8 0" />
      </svg>
    </div>
    <div>
      <p
        className="font-heading font-bold text-base mb-1"
        style={{ color: "var(--brand-on-surface)" }}>
        Your order is empty
      </p>
      <p className="text-sm" style={{ color: "var(--brand-secondary-text)" }}>
        Add dishes from the menu to get started.
      </p>
    </div>
    <button
      type="button"
      onClick={onClose}
      className="
        px-6 py-2.5 rounded-xl font-bold text-sm
        transition-all duration-200 hover:opacity-90 active:scale-95
      "
      style={{
        background: "var(--brand-primary)",
        color: "var(--brand-on-primary)",
      }}>
      Browse Menu
    </button>
  </div>
);

// ─── Main Drawer ───────────────────────────────────────────────
export const CartDrawer: React.FC = () => {
  const { items, isOpen, closeCart, subtotal, delivery } = useCart();
  const siteStatus = useSiteStatus();
  const stopped = siteStatus?.kind === "stopped";
  // Takeaway packs, as for delivery or pickup (dine-in drops them at checkout). Delivery once the address is priced.
  const { packs, vat, delivery: deliveryFee, deliveryPending, total } = cartTotals(
    items.map((i) => ({ pack: i.pack, quantity: i.quantity })),
    subtotal,
    delivery.located?.feeNaira ?? null
  );

  const availableItems = items.filter((i) => i.isAvailable);
  const unavailableItems = items.filter((i) => !i.isAvailable);
  const hasUnavailable = unavailableItems.length > 0;

  return (
    <>
      {/* ── Backdrop ── */}
      {isOpen && (
        <div
          role="presentation"
          className="fixed inset-0 z-40"
          style={{ background: "rgba(0,0,0,0.6)", backdropFilter: "blur(3px)" }}
          onClick={closeCart}
          aria-hidden="true"
        />
      )}

      {/* ── Drawer panel ── */}
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Your Order"
        className="
          fixed top-0 right-0 z-50
          h-full w-full max-w-md
          flex flex-col
          transition-transform duration-300 ease-in-out
        "
        style={{
          background: "var(--brand-surface)",
          borderLeft: "1px solid var(--glass-border)",
          transform: isOpen ? "translateX(0)" : "translateX(100%)",
        }}>
        {/* ── Drawer Header ── */}
        <div
          className="flex items-center justify-between px-6 py-5 shrink-0"
          style={{ borderBottom: "1px solid var(--glass-border)" }}>
          <h2
            className="font-heading font-bold text-xl"
            style={{ color: "var(--brand-on-surface)" }}>
            Your Order
          </h2>
          <button
            type="button"
            onClick={closeCart}
            aria-label="Close cart"
            className="
              h-8 w-8 rounded-full flex items-center justify-center
              font-bold text-base
              transition-colors hover:bg-[var(--brand-surface-high)]
            "
            style={{ color: "var(--brand-secondary-text)" }}>
            ×
          </button>
        </div>

        {/* ── Body ── */}
        {items.length === 0 ? (
          <CartEmpty onClose={closeCart} />
        ) : (
          <>
            {/* Cart lines */}
            <div className="flex-1 overflow-y-auto no-scrollbar px-5 py-4 space-y-3">
              {/* Available items */}
              {availableItems.map((item) => (
                <CartLineRow key={item.cartLineId} item={item} />
              ))}

              {/* Delivery: enter the address here to see the fee and the full total before checkout (no account needed) */}
              <div className="rounded-xl p-4" style={{ background: "var(--brand-surface-high)", border: "1px solid var(--glass-border)" }}>
                <CartDelivery variant="dark" />
              </div>

              {/* Unavailable/sold-out items */}
              {hasUnavailable && (
                <>
                  <div
                    className="text-[10px] font-bold uppercase tracking-widest pt-2 pb-1"
                    style={{ color: "var(--brand-secondary-text)" }}>
                    Sold Out — Remove to proceed
                  </div>
                  {unavailableItems.map((item) => (
                    <CartLineRow key={item.cartLineId} item={item} />
                  ))}
                </>
              )}
            </div>

            {/* ── Order Summary + CTA ── */}
            <div
              className="shrink-0 px-5 pb-6 pt-4"
              style={{ borderTop: "1px solid var(--glass-border)" }}>
              {/* Summary rows */}
              <div className="space-y-2 mb-4">
                <div className="flex items-center justify-between">
                  <span
                    className="text-sm"
                    style={{ color: "var(--brand-secondary-text)" }}>
                    Subtotal
                  </span>
                  <span
                    className="text-sm font-semibold tabular-nums"
                    style={{ color: "var(--brand-on-surface)" }}>
                    ₦{subtotal.toLocaleString()}
                  </span>
                </div>
                {packs > 0 && (
                  <div className="flex items-center justify-between">
                    <span className="text-sm" style={{ color: "var(--brand-secondary-text)" }}>
                      Takeaway packs
                    </span>
                    <span className="text-sm font-semibold tabular-nums" style={{ color: "var(--brand-on-surface)" }}>
                      ₦{packs.toLocaleString()}
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between">
                  <span className="text-sm" style={{ color: "var(--brand-secondary-text)" }}>
                    VAT 7.5%
                  </span>
                  <span className="text-sm font-semibold tabular-nums" style={{ color: "var(--brand-on-surface)" }}>
                    ₦{vat.toLocaleString("en-NG", { maximumFractionDigits: 2 })}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm" style={{ color: "var(--brand-secondary-text)" }}>
                    Delivery
                  </span>
                  <span
                    className="text-sm font-semibold tabular-nums"
                    style={{ color: deliveryPending ? "var(--brand-secondary-text)" : "var(--brand-on-surface)" }}>
                    {deliveryPending ? "enter your address" : `₦${(deliveryFee ?? 0).toLocaleString("en-NG")}`}
                  </span>
                </div>
              </div>

              {/* Total */}
              <div
                className="flex items-center justify-between py-3 mb-5"
                style={{ borderTop: "1px solid var(--brand-outline-variant)" }}>
                <span
                  className="font-heading font-bold text-lg"
                  style={{ color: "var(--brand-on-surface)" }}>
                  {deliveryPending ? "Total (before delivery)" : "Total"}
                </span>
                <span
                  className="font-heading font-black text-xl tabular-nums"
                  style={{ color: "var(--brand-on-surface)" }}>
                  ₦{total.toLocaleString("en-NG", { maximumFractionDigits: 2 })}
                </span>
              </div>

              <PrepTimeNote className="mb-4" />

              {/* Sold-out warning */}
              {hasUnavailable && (
                <p
                  className="text-xs text-center mb-3 font-medium"
                  style={{ color: "var(--brand-error)" }}
                  role="alert">
                  Remove sold-out items before checking out.
                </p>
              )}

              {stopped && siteStatus && (
                <div data-testid="cart-closed" role="alert" className="mb-3 rounded-xl p-3 text-xs" style={{ background: "rgba(248,113,113,0.1)", border: "1px solid rgba(248,113,113,0.35)", color: "var(--brand-on-surface)" }}>
                  <p className="font-bold">{statusCopy(siteStatus)?.title}</p>
                  <p className="mt-0.5" style={{ color: "var(--brand-secondary-text)" }}>
                    {statusCopy(siteStatus)?.detail} Your cart is saved.
                  </p>
                </div>
              )}

              {/* Go to Checkout CTA */}
              <Link
                href="/checkout"
                onClick={closeCart}
                className={`
                  w-full flex items-center justify-center gap-2
                  h-13 rounded-xl font-bold text-sm
                  transition-all duration-200 hover:opacity-90 active:scale-[0.98]
                  focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-primary)]
                  ${hasUnavailable || availableItems.length === 0 || stopped ? "pointer-events-none opacity-40" : ""}
                `}
                style={{
                  background: "var(--brand-primary)",
                  color: "var(--brand-on-primary)",
                  padding: "0 1.25rem",
                  height: "3.25rem",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "0.5rem",
                  borderRadius: "0.75rem",
                }}
                aria-disabled={hasUnavailable || availableItems.length === 0 || stopped}>
                Go to Checkout
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true">
                  <path d="M5 12h14" />
                  <path d="m12 5 7 7-7 7" />
                </svg>
              </Link>
            </div>
          </>
        )}
      </aside>
    </>
  );
};
