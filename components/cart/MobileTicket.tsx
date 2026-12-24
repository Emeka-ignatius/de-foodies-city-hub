"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCart } from "@/lib/cart-store";
import { naira } from "@/lib/whatsapp";
import { cartTotals } from "@/lib/cart-totals";
import { cartBarHidden } from "@/lib/cart-bar";
import { CartDelivery } from "@/components/cart/CartDelivery";
import { PrepTimeNote } from "@/components/PrepTimeNote";
import { useSiteStatus } from "@/lib/site-status-client";
import { statusCopy } from "@/lib/branch-pause";
import { TicketPeek, type PrintedLine } from "@/components/preorder/TicketPeek";
import { useTicketDrawer } from "@/components/preorder/useTicketDrawer";

const PAPER = "#FBEFE6";
const INK = "#3A0A0A";
const INK_SOFT = "#6B3B36";

const Perf = () => <div className="my-4 border-t-2 border-dashed" style={{ borderColor: "rgba(58,10,10,.3)" }} aria-hidden="true" />;

/**
 * Phones only: the cart as a paper ticket, the same one customers know from the pre-order page.
 * The end of the ticket peeks up from the bottom and prints a line each time a dish is added; tap or swipe it up to
 * pull out the whole ticket, change quantities, and go to checkout. Desktop keeps the side cart drawer.
 */
export function MobileTicket() {
  const { items, itemCount, subtotal, isOpen, closeCart, updateQty, removeItem, delivery } = useCart();
  const pathname = usePathname();
  const { isPhone, open, openTicket, closeTicket, dismiss, drawerRef, bodyRef, handleProps } = useTicketDrawer();
  const [lastPrinted, setLastPrinted] = useState<PrintedLine | null>(null);
  const prevQty = useRef<Map<string, number> | null>(null);
  const printN = useRef(0);

  // Print a line on the peek strip whenever a dish is added or its quantity goes up.
  useEffect(() => {
    const now = new Map(items.map((i) => [i.cartLineId, i.quantity]));
    const before = prevQty.current;
    prevQty.current = now;
    if (!before) return; // first render (cart restored from storage): nothing was just added
    const added = items.find((i) => i.quantity > (before.get(i.cartLineId) ?? 0));
    if (added) setLastPrinted({ n: ++printN.current, title: added.title, price: added.lineUnitPrice });
  }, [items]);

  // The navbar's cart button opens the shared cart; on a phone that means this ticket instead of the side drawer.
  useEffect(() => {
    if (isPhone && isOpen) {
      closeCart();
      if (itemCount > 0) openTicket();
    }
  }, [isPhone, isOpen, itemCount, closeCart, openTicket]);

  // Leaving the page (e.g. Checkout) closes it quietly, so the next page isn't left scroll-locked.
  useEffect(() => {
    dismiss();
  }, [pathname, dismiss]);

  // An emptied ticket has nothing to show.
  useEffect(() => {
    if (open && itemCount === 0) closeTicket();
  }, [open, itemCount, closeTicket]);

  const siteStatus = useSiteStatus();
  const stopped = siteStatus?.kind === "stopped";

  // Not on checkout or the sign-in pages: the peek strip would sit on top of their buttons.
  if (cartBarHidden(pathname) || (itemCount === 0 && !open)) return null;

  // Takeaway packs, as for delivery or pickup (dine-in drops them at checkout). Delivery once the address is priced.
  const { vat: tax, packs, delivery: deliveryFee, deliveryPending, total } = cartTotals(
    items.map((i) => ({ pack: i.pack, quantity: i.quantity })),
    subtotal,
    delivery.located?.feeNaira ?? null
  );
  const unavailable = items.filter((i) => !i.isAvailable);

  return (
    <div className="lg:hidden">
      {open && <div className="fixed inset-0 z-30" style={{ background: "rgba(20,0,0,.6)", touchAction: "none" }} onClick={closeTicket} aria-hidden="true" />}

      <aside ref={drawerRef} role="dialog" aria-modal={open || undefined} aria-label="Your order ticket" className={`pf-drawer ${open ? "is-open" : ""}`}>
        <div className="shrink-0" style={{ touchAction: "none" }} {...handleProps}>
          <span className="pf-zigzag pf-zigzag-up block" aria-hidden="true" />
          <div className="relative flex h-11 items-center justify-center font-mono" style={{ background: PAPER, color: INK }}>
            <span className="h-1.5 w-12 rounded-full" style={{ background: "rgba(58,10,10,.3)" }} aria-hidden="true" />
            <button type="button" onClick={closeTicket} className="absolute right-3 top-1 h-9 rounded-full border-2 px-3 text-xs font-bold" style={{ borderColor: "rgba(58,10,10,.3)" }}>
              ✕ Menu
            </button>
          </div>
        </div>

        <div ref={bodyRef} className="pf-drawer-body">
          <div className="pf-sheet relative">
            <div className="relative px-5 pt-4 pb-6 font-mono" style={{ background: PAPER, color: INK }}>
              <div className="text-center">
                <p className="font-heading font-black text-lg tracking-widest">DE-FOODIES CITY HUB</p>
                <p className="mt-1 text-xs tracking-[0.3em]" style={{ color: INK_SOFT }}>
                  YOUR TICKET
                </p>
              </div>
              <Perf />

              <ul className="space-y-3" aria-label="Your order">
                {items.map((i) => (
                  <li key={i.cartLineId} className="pf-line text-sm" style={i.isAvailable ? undefined : { opacity: 0.6 }}>
                    <div className="flex items-start justify-between gap-3">
                      <span className="font-bold leading-snug">
                        {i.title}
                        {i.selectedModifiers.length > 0 && (
                          <span className="block text-xs font-normal" style={{ color: INK_SOFT }}>
                            {i.selectedModifiers.map((m) => m.optionName || m.groupName).join(", ")}
                          </span>
                        )}
                        {!i.isAvailable && (
                          <span className="block text-xs font-black" style={{ color: "#9B1111" }}>
                            SOLD OUT · remove to continue
                          </span>
                        )}
                      </span>
                      <span className="font-bold tabular-nums whitespace-nowrap">{naira(i.lineTotal)}</span>
                    </div>
                    <div className="mt-1.5 flex items-center gap-2" role="group" aria-label={`Quantity for ${i.title}`}>
                      <button
                        type="button"
                        onClick={() => (i.quantity > 1 ? updateQty(i.cartLineId, i.quantity - 1) : removeItem(i.cartLineId))}
                        aria-label={i.quantity > 1 ? `Remove one ${i.title}` : `Remove ${i.title}`}
                        className="h-7 w-7 rounded-full border-2 font-black leading-none"
                        style={{ borderColor: INK }}>
                        −
                      </button>
                      <span className="w-5 text-center font-bold tabular-nums" aria-live="polite">
                        {i.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateQty(i.cartLineId, i.quantity + 1)}
                        disabled={!i.isAvailable}
                        aria-label={`Add one more ${i.title}`}
                        className="h-7 w-7 rounded-full border-2 font-black leading-none disabled:opacity-40"
                        style={{ borderColor: INK }}>
                        +
                      </button>
                      <span className="text-xs" style={{ color: INK_SOFT }}>
                        × {naira(i.lineUnitPrice)}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>

              <Perf />
              <CartDelivery variant="paper" />
              <Perf />
              <dl className="space-y-1 text-sm">
                <div className="flex justify-between">
                  <dt>Food</dt>
                  <dd className="tabular-nums">{naira(subtotal)}</dd>
                </div>
                {packs > 0 && (
                  <div className="flex justify-between">
                    <dt>Takeaway packs</dt>
                    <dd className="tabular-nums">{naira(packs)}</dd>
                  </div>
                )}
                <div className="flex justify-between">
                  <dt>VAT 7.5%</dt>
                  <dd className="tabular-nums">{naira(tax)}</dd>
                </div>
                <div className="flex justify-between" style={deliveryPending ? { color: INK_SOFT } : undefined}>
                  <dt>Delivery</dt>
                  <dd className="tabular-nums">{deliveryPending ? "enter your address" : naira(deliveryFee ?? 0)}</dd>
                </div>
                <div className="flex items-baseline justify-between pt-2 text-lg font-black">
                  <dt>{deliveryPending ? "TOTAL (before delivery)" : "TOTAL"}</dt>
                  <dd className="tabular-nums">{naira(total)}</dd>
                </div>
              </dl>
              <PrepTimeNote variant="paper" className="mt-2" />
              {deliveryPending && (
                <p className="mt-1 text-[11px]" style={{ color: INK_SOFT }}>
                  Add your address above to see the delivery fee. No account needed.
                </p>
              )}

              {stopped && siteStatus ? (
                <div className="mt-5" data-testid="cart-closed">
                  <p role="alert" className="text-sm font-bold" style={{ color: "#9B1111" }}>
                    {statusCopy(siteStatus)?.title}
                  </p>
                  <p className="mt-0.5 text-xs" style={{ color: INK_SOFT }}>
                    {statusCopy(siteStatus)?.detail} Your cart is saved.
                  </p>
                  <div aria-disabled="true" className="mt-3 flex h-14 w-full items-center justify-center rounded-xl font-heading font-black text-base opacity-40" style={{ background: "#590202", color: PAPER }}>
                    Checkout paused
                  </div>
                </div>
              ) : unavailable.length > 0 ? (
                <p role="alert" className="mt-5 text-sm font-bold" style={{ color: "#9B1111" }}>
                  Remove {unavailable.map((i) => i.title).join(", ")} to continue.
                </p>
              ) : (
                <Link
                  href="/checkout"
                  className="mt-5 flex h-14 w-full items-center justify-center rounded-xl font-heading font-black text-base active:scale-[0.98]"
                  style={{ background: "#590202", color: PAPER }}>
                  Checkout · {naira(total)}
                </Link>
              )}
            </div>
            <div className="pf-zigzag" aria-hidden="true" />
          </div>
        </div>
      </aside>

      {!open && <TicketPeek count={itemCount} total={total} lastPrinted={lastPrinted} paidLabel={null} onOpen={openTicket} />}
    </div>
  );
}
