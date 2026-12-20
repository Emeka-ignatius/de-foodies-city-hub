"use client";

import React from "react";
import { AddressSearch } from "@/components/delivery/AddressSearch";
import { useCart } from "@/lib/cart-store";

/**
 * "Where are we delivering?" inside the cart, so the delivery fee and the full total are known before checkout,
 * with no account. What is entered here carries over to checkout (it is kept with the cart).
 */
export function CartDelivery({ variant }: { variant: "paper" | "dark" }) {
  const { delivery, setDeliveryAddress, setDeliveryLocation, items } = useCart();
  const paper = variant === "paper";

  return (
    <div data-testid="cart-delivery">
      <label
        htmlFor={`cart-delivery-address-${variant}`}
        className={paper ? "block text-xs font-bold tracking-widest" : "block text-xs font-bold uppercase tracking-wider"}
        style={{ color: paper ? "#6B3B36" : "var(--brand-secondary-text)" }}>
        {paper ? "DELIVER TO" : "Deliver to"}
      </label>
      <AddressSearch
        menuItemIds={items.map((i) => i.menuItemId)}
        value={delivery.address}
        onChange={setDeliveryAddress}
        located={delivery.located}
        onLocated={setDeliveryLocation}
        inputId={`cart-delivery-address-${variant}`}
        placeholder="Street and area, e.g. 14 Adeola Odeku St, Victoria Island"
        inputClassName="h-11 rounded-xl px-3 text-sm outline-none focus:ring-2 focus:ring-[var(--brand-primary)]"
        inputStyle={
          paper
            ? { background: "#fff", color: "#3A0A0A", border: "1px solid rgba(58,10,10,.35)" }
            : { background: "var(--brand-surface-high)", color: "var(--brand-on-surface)", border: "1px solid var(--brand-outline-variant)" }
        }
        buttonStyle={paper ? { background: "#590202", color: "#FBEFE6" } : { background: "var(--brand-primary)", color: "var(--brand-on-primary)" }}
        tone={paper ? { muted: "#6B3B36", error: "#9B1111", accent: "#3A0A0A" } : { muted: "var(--brand-secondary-text)", error: "var(--brand-error)", accent: "var(--brand-on-surface)" }}
      />
    </div>
  );
}
