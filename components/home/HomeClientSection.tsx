"use client";

import React, { useEffect, useRef, useState } from "react";
import { dishPack } from "@/constants/pricing";
import { BentoGrid } from "@/components/bento/BentoGrid";
import { BentoMenuItem } from "@/components/bento/BentoCard";
import { ItemDetailModal } from "@/components/menu/ItemDetailModal";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { useCart } from "@/lib/cart-store";
import type { HomepagePromos } from "@/lib/homepage-promos";
import type { SiteStatus } from "@/lib/branch-pause";

export interface HomeClientSectionProps {
  items: BentoMenuItem[];
  isBranchActive: boolean;
  branchName: string;
  status?: SiteStatus;
  promos?: HomepagePromos;
  /** Server-rendered blocks passed in by the page: the first-order offer above the menu, Google reviews below it */
  offerSlot?: React.ReactNode;
  reviewsSlot?: React.ReactNode;
}

const hasChoices = (item: BentoMenuItem) => (item.modifierGroups ?? []).some((g) => g.options.length > 0);

export const HomeClientSection: React.FC<HomeClientSectionProps> = ({
  items,
  isBranchActive,
  branchName,
  status,
  promos,
  offerSlot,
  reviewsSlot,
}) => {
  const [selectedItem, setSelectedItem] = useState<BentoMenuItem | null>(null);
  const [added, setAdded] = useState<{ n: number; title: string } | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const { addItem } = useCart();

  useEffect(() => () => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
  }, []);

  /**
   * The add (+) button, the same rule as the pre-order menu: a dish with options (a combo) opens the choices;
   * anything else goes straight into the cart with no pop-up. Phones see it print on the ticket at the bottom.
   */
  const quickAdd = (item: BentoMenuItem) => {
    if (!item.isAvailable || !isBranchActive) return;
    if (hasChoices(item)) return setSelectedItem(item);
    const price = Number(item.basePrice);
    addItem({
      menuItemId: item.id,
      title: item.title,
      imageUrl: item.imageUrl,
      unit: item.unit ?? null,
      basePrice: price,
      selectedModifiers: [],
      lineUnitPrice: price,
      quantity: 1,
      isAvailable: true,
      pack: dishPack({ slug: item.slug, categorySlug: item.category.slug, isCombo: item.isCombo, packFee: item.packFee }),
    });
    setAdded((a) => ({ n: (a?.n ?? 0) + 1, title: item.title }));
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setAdded(null), 2200);
  };

  return (
    <>
      {offerSlot}
      <BentoGrid
        items={items}
        isBranchActive={isBranchActive}
        branchName={branchName}
        status={status}
        onSelectItem={(item) => setSelectedItem(item)}
        onAddItem={quickAdd}
        promos={promos}
      />

      {reviewsSlot}

      <SiteFooter />

      {/* Screen 02 — Item Detail Modal: tapping a card, or choosing options for a combo */}
      <ItemDetailModal
        item={selectedItem}
        onClose={() => setSelectedItem(null)}
      />

      {/* Desktop confirmation (phones already see the line print on the ticket at the bottom) */}
      <div aria-live="polite" className="max-lg:sr-only fixed top-20 left-1/2 -translate-x-1/2 z-40 pointer-events-none">
        {added && (
          <p
            key={added.n}
            className="pf-pop rounded-full px-5 py-2.5 text-sm font-bold shadow-lg"
            style={{ background: "var(--brand-on-surface)", color: "var(--brand-surface)" }}>
            ✓ {added.title} added to your cart
          </p>
        )}
      </div>
    </>
  );
};
