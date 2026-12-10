"use client";

import React, { useState } from "react";
import { dishPack } from "@/constants/pricing";
import { toast } from "sonner";
import { useCart } from "@/lib/cart-store";
import { ItemDetailModal } from "@/components/menu/ItemDetailModal";
import type { BentoMenuItem } from "@/components/bento/BentoCard";

/** The dish page's order button: same rule as the menu (choices open the picker, anything else goes straight in). */
export function DishOrderButton({ item, label }: { item: BentoMenuItem; label: string }) {
  const { addItem, openCart } = useCart();
  const [picking, setPicking] = useState(false);
  const hasChoices = (item.modifierGroups ?? []).some((g) => g.options.length > 0);

  const order = () => {
    if (hasChoices) return setPicking(true);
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
    toast.success(`${item.title} added to your cart`, { action: { label: "View cart", onClick: openCart } });
  };

  return (
    <>
      <button
        type="button"
        onClick={order}
        className="h-12 px-6 rounded-xl inline-flex items-center font-heading font-bold text-sm sm:text-base active:scale-[0.98]"
        style={{ background: "var(--brand-primary)", color: "var(--brand-on-primary)" }}>
        {hasChoices ? "Choose options" : label}
      </button>
      <ItemDetailModal item={picking ? item : null} onClose={() => setPicking(false)} />
    </>
  );
}
