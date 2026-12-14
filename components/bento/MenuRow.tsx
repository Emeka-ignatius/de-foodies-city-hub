"use client";

import React from "react";
import Image from "next/image";
import Link from "next/link";
import type { BentoMenuItem } from "./BentoCard";
import { startingPriceOf } from "@/lib/starting-price";

const naira = (n: number) => `₦${n.toLocaleString("en-NG")}`;

/**
 * Phones: one dish as a compact row (small photo beside the name, price and Add), the same shape as the pre-order
 * menu, so several dishes fit on a screen. Bigger screens keep the photo cards.
 */
export function MenuRow({
  item,
  inCart,
  isBranchActive,
  onAdd,
  onSelect,
}: {
  item: BentoMenuItem;
  /** How many of this dish are already in the cart (shown on the photo) */
  inCart: number;
  isBranchActive: boolean;
  onAdd?: (item: BentoMenuItem) => void;
  onSelect?: (item: BentoMenuItem) => void;
}) {
  const available = item.isAvailable && isBranchActive;
  const hasChoices = (item.modifierGroups ?? []).some((g) => g.options.length > 0);
  // The cheapest way to order it (base + the cheapest pick of each required choice), not just the base price
  const { price, from: priced } = startingPriceOf(item);

  return (
    <article className="flex rounded-2xl overflow-hidden" style={{ background: "var(--brand-surface)", border: "1px solid var(--brand-outline-variant)", opacity: available ? 1 : 0.6 }}>
      <button
        type="button"
        onClick={() => onSelect?.(item)}
        aria-label={`More about ${item.title}`}
        className="relative m-3 mr-0 h-24 w-24 shrink-0 overflow-hidden rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-primary)]"
        style={{ background: "var(--brand-surface-high)" }}>
        {item.imageUrl ? (
          <Image src={item.imageUrl} alt="" fill sizes="96px" className={`object-cover ${available ? "" : "grayscale"}`} />
        ) : (
          <span className="absolute inset-0 flex items-center justify-center font-heading font-black text-4xl" style={{ color: "var(--brand-surface-highest)" }} aria-hidden="true">
            {item.title.charAt(0)}
          </span>
        )}
        {inCart > 0 && (
          <span key={inCart} className="pf-pop absolute top-1.5 left-1.5 rounded-full px-2 py-0.5 text-xs font-black" style={{ background: "var(--brand-primary)", color: "var(--brand-on-primary)" }}>
            ×{inCart}
          </span>
        )}
      </button>

      <div className="p-3 pl-3 flex min-w-0 flex-1 flex-col gap-2 overflow-hidden">
        <div className="min-w-0">
          <h3 className="font-heading font-bold text-[15px] leading-snug line-clamp-2" style={{ color: "var(--brand-on-surface)" }}>
            {/* A real link to the dish's own page, so search engines can find every dish */}
            {item.slug ? (
              <Link href={`/menu/${item.slug}`} className="hover:underline underline-offset-4">
                {item.title}
              </Link>
            ) : (
              item.title
            )}
          </h3>
          {item.description && (
            <p className="mt-1 text-xs line-clamp-2" style={{ color: "var(--brand-secondary-text)" }}>
              {item.description}
            </p>
          )}
        </div>
        <div className="mt-auto flex items-center justify-between gap-2">
          {/* "from" sits on its own small line so price + button fit side by side on narrow phones */}
          <span className="min-w-0 flex flex-col leading-tight font-heading font-black text-base tabular-nums whitespace-nowrap" style={{ color: "var(--brand-primary)" }}>
            {priced && <span className="text-[11px] font-bold uppercase tracking-wider" style={{ color: "var(--brand-secondary-text)" }}>from</span>}
            {naira(price)}
          </span>
          {available ? (
            <button
              type="button"
              onClick={() => onAdd?.(item)}
              aria-label={`${hasChoices ? "Choose options for" : "Add"} ${item.title}`}
              className="h-10 shrink-0 px-3.5 rounded-xl font-heading font-bold text-sm whitespace-nowrap transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-primary)]"
              style={{ background: "var(--brand-primary)", color: "var(--brand-on-primary)" }}>
              {hasChoices ? "Choose +" : "Add +"}
            </button>
          ) : (
            <span className="text-xs font-bold uppercase tracking-wider px-3 py-1.5 rounded-full" style={{ background: "var(--brand-surface-high)", color: "var(--brand-secondary-text)" }}>
              Sold out
            </span>
          )}
        </div>
      </div>
    </article>
  );
}
