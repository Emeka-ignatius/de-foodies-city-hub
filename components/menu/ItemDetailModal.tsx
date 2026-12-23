"use client";

/**
 * Screen 02 — Item & Combo Detail Modal
 * Opens when a customer taps any BentoCard.
 * Desktop: centred modal. Mobile: bottom sheet.
 */

import React, { useState, useEffect, useCallback, useId } from "react";
import { dishPack } from "@/constants/pricing";
import Image from "next/image";
import { BentoMenuItem } from "@/components/bento/BentoCard";
import { useCart } from "@/lib/cart-store";
import { metaTrack } from "@/lib/meta-pixel";
import { footprint } from "@/lib/footprints";
import { startingPriceOf } from "@/lib/starting-price";
import {
  IModifierGroup,
  IModifierOption,
  ISelectedModifier,
  ItemDetailModalProps,
} from "@/lib/types";

// ─── Sub-components ───────────────────────────────────────────

/** A single radio-style modifier row */
const ModifierRow: React.FC<{
  option: IModifierOption;
  isSelected: boolean;
  onSelect: () => void;
  groupId: string;
}> = ({ option, isSelected, onSelect, groupId }) => {
  const delta = Number(option.priceDelta);

  return (
    <label
      className="
        flex items-center justify-between
        w-full px-4 py-3.5 rounded-xl cursor-pointer
        transition-all duration-150
        border
      "
      style={{
        background: isSelected ? "rgba(242,159,5,0.08)" : "transparent",
        borderColor: isSelected
          ? "var(--brand-primary)"
          : "var(--brand-outline-variant)",
      }}>
      <div className="flex items-center gap-3">
        {/* Radio indicator */}
        <span
          className="h-5 w-5 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors duration-150"
          style={{
            borderColor: isSelected
              ? "var(--brand-primary)"
              : "var(--brand-outline)",
            background: isSelected ? "var(--brand-primary)" : "transparent",
          }}
          aria-hidden="true">
          {isSelected && (
            <span
              className="h-2 w-2 rounded-full"
              style={{ background: "var(--brand-on-primary)" }}
            />
          )}
        </span>

        <input
          type="radio"
          name={groupId}
          value={option.id}
          checked={isSelected}
          onChange={onSelect}
          className="sr-only"
          aria-label={`${option.name}${delta !== 0 ? `, +₦${delta.toLocaleString()}` : ""}`}
        />

        <span
          className="text-sm font-medium"
          style={{ color: "var(--brand-on-surface)" }}>
          {option.name}
        </span>
      </div>

      <span
        className="text-sm font-bold tabular-nums"
        style={{
          color:
            delta === 0
              ? "var(--brand-secondary-text)"
              : "var(--brand-on-surface)",
        }}>
        {delta === 0 ? "+₦0" : `+₦${delta.toLocaleString()}`}
      </span>
    </label>
  );
};

// ─── Main Modal ───────────────────────────────────────────────
export const ItemDetailModal: React.FC<ItemDetailModalProps> = ({
  item,
  onClose,
}) => {
  const { addItem, openCart } = useCart();
  const headingId = useId();

  // Per-group selected option IDs
  const [selectedOptions, setSelectedOptions] = useState<
    Record<string, string>
  >({});
  const [quantity, setQuantity] = useState(1);

  // Reset selections when item changes
  useEffect(() => {
    setSelectedOptions({});
    setQuantity(1);
  }, [item?.id]);

  // Meta ads: "looked at this dish"
  useEffect(() => {
    if (!item) return;
    const { price } = startingPriceOf(item);
    metaTrack("ViewContent", { content_type: "product", content_ids: [item.id], content_name: item.title, value: price, currency: "NGN" });
    footprint("dish_view", { menuItemId: item.id, label: item.title, value: price, path: window.location.pathname });
  }, [item]);

  // Close on Escape
  useEffect(() => {
    if (!item) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [item, onClose]);

  // Lock body scroll when open
  useEffect(() => {
    if (!item) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [item]);

  const handleOptionSelect = useCallback(
    (groupId: string, optionId: string) => {
      setSelectedOptions((prev) => ({ ...prev, [groupId]: optionId }));
    },
    [],
  );

  if (!item) return null;

  const groups: IModifierGroup[] = item.modifierGroups ?? [];
  const requiredGroups = groups.filter((g) => g.isRequired);
  const optionalGroups = groups.filter((g) => !g.isRequired);

  // Validate — all required groups must have a selection
  const allRequiredMet = requiredGroups.every((g) => !!selectedOptions[g.id]);

  // Live price calculation
  const basePrice = Number(item.basePrice);
  const modifierTotal = groups.reduce((acc, group) => {
    const selectedId = selectedOptions[group.id];
    if (!selectedId) return acc;
    const opt = group.options.find((o) => o.id === selectedId);
    return acc + (opt ? Number(opt.priceDelta) : 0);
  }, 0);
  const lineUnitPrice = basePrice + modifierTotal;
  const liveTotal = lineUnitPrice * quantity;

  const isAvailable = item.isAvailable;

  const handleAddToCart = () => {
    if (!allRequiredMet || !isAvailable) return;

    const selectedModifiers: ISelectedModifier[] = groups
      .filter((g) => selectedOptions[g.id])
      .map((g) => {
        const opt = g.options.find((o) => o.id === selectedOptions[g.id])!;
        return {
          groupId: g.id,
          groupName: g.name,
          optionId: opt.id,
          optionName: opt.name,
          priceDelta: Number(opt.priceDelta),
        };
      });

    addItem({
      menuItemId: item.id,
      title: item.title,
      imageUrl: item.imageUrl,
      unit: item.unit ?? null,
      basePrice,
      selectedModifiers,
      lineUnitPrice,
      quantity,
      isAvailable: true,
      pack: dishPack({ slug: item.slug, categorySlug: item.category.slug, isCombo: item.isCombo, packFee: item.packFee }),
    });

    onClose();
    openCart();
  };

  return (
    <>
      {/* ── Backdrop ── */}
      <div
        role="presentation"
        className="fixed inset-0 z-50"
        style={{ background: "rgba(0,0,0,0.75)", backdropFilter: "blur(4px)" }}
        onClick={onClose}
        aria-hidden="true"
      />

      {/* ── Modal panel ── */}
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={headingId}
        className="
          fixed z-50 inset-x-0 bottom-0
          sm:inset-0 sm:flex sm:items-center sm:justify-center sm:p-4
        ">
        <div
          className="
            w-full sm:w-full sm:max-w-2xl
            max-h-[92dvh] sm:max-h-[90vh]
            flex flex-col
            rounded-t-3xl sm:rounded-2xl
            overflow-hidden
          "
          style={{
            background: "var(--brand-surface)",
            border: "1px solid var(--glass-border)",
          }}
          onClick={(e) => e.stopPropagation()}>
          {/* ── Modal Header ── */}
          <div
            className="flex items-center justify-between px-5 py-4 shrink-0"
            style={{ borderBottom: "1px solid var(--glass-border)" }}>
            <h2
              id={headingId}
              className="font-heading font-bold text-base"
              style={{ color: "var(--brand-on-surface)" }}>
              De-Foodies City Hub
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="
                h-8 w-8 rounded-full flex items-center justify-center
                text-sm font-bold
                transition-colors duration-200
                hover:bg-[var(--brand-surface-high)]
              "
              style={{ color: "var(--brand-secondary-text)" }}>
              ×
            </button>
          </div>

          {/* ── Scrollable body ── */}
          <div className="flex-1 overflow-y-auto no-scrollbar">
            {/* Dish photo */}
            <div className="relative w-full aspect-[16/9] shrink-0 bg-[var(--brand-surface-high)]">
              {item.imageUrl ? (
                <Image
                  src={item.imageUrl}
                  alt={item.title}
                  fill
                  className="object-cover"
                  priority
                />
              ) : (
                <div
                  className="absolute inset-0 flex items-center justify-center text-xs font-bold uppercase tracking-widest"
                  style={{ color: "var(--brand-secondary-text)" }}
                  aria-label="No image">
                  img
                </div>
              )}

              {/* Badge chips over photo */}
              <div className="absolute top-3 left-3 flex items-center gap-2">
                {item.isFeatured && (
                  <span
                    className="text-[10px] font-bold uppercase tracking-wide px-2.5 py-1 rounded-full"
                    style={{
                      background: "var(--brand-surface-highest)",
                      color: "var(--brand-on-surface)",
                    }}>
                    Popular
                  </span>
                )}
                {item.isCombo && (
                  <span className="pill-brand text-[10px]">
                    Signature Combo
                  </span>
                )}
              </div>
            </div>

            {/* Dish info */}
            <div
              className="px-5 pt-5 pb-4"
              style={{
                borderBottom: "1px solid var(--brand-outline-variant)",
              }}>
              <div className="flex items-start justify-between gap-4">
                <h3
                  className="font-heading font-bold text-2xl leading-tight"
                  style={{ color: "var(--brand-on-surface)" }}>
                  {item.title}
                </h3>
                <span
                  className="font-heading font-bold text-2xl tabular-nums shrink-0"
                  style={{ color: "var(--brand-on-surface)" }}>
                  ₦{liveTotal.toLocaleString()}
                </span>
              </div>

              {item.description && (
                <p
                  className="mt-2 text-sm leading-relaxed"
                  style={{ color: "var(--brand-secondary-text)" }}>
                  {item.description}
                </p>
              )}
            </div>

            {/* ── Modifier groups ── */}
            <div
              className="px-5 pb-32 space-y-6"
              style={{
                borderBottom: "1px solid var(--brand-outline-variant)",
              }}>
              {/* Required groups */}
              {requiredGroups.map((group) => (
                <section
                  key={group.id}
                  aria-label={group.name}
                  className="pt-4">
                  <div className="flex items-center justify-between mb-3 pb-3">
                    <div>
                      <h4
                        className="font-heading font-bold text-base"
                        style={{ color: "var(--brand-on-surface)" }}>
                        {group.name}
                      </h4>
                      <p
                        className="text-xs mt-0.5"
                        style={{ color: "var(--brand-secondary-text)" }}>
                        Required • Choose 1
                      </p>
                    </div>
                    <span
                      className="text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-md"
                      style={{ background: "#3A0000", color: "#FFB4A8" }}>
                      REQUIRED
                    </span>
                  </div>

                  <div
                    className="space-y-2"
                    role="radiogroup"
                    aria-label={group.name}>
                    {group.options.map((opt) => (
                      <ModifierRow
                        key={opt.id}
                        option={opt}
                        isSelected={selectedOptions[group.id] === opt.id}
                        onSelect={() => handleOptionSelect(group.id, opt.id)}
                        groupId={group.id}
                      />
                    ))}
                  </div>
                </section>
              ))}

              {/* Optional groups */}
              {optionalGroups.map((group) => (
                <section key={group.id} aria-label={group.name}>
                  <div
                    className="flex items-center justify-between mb-3 pb-3"
                    style={{
                      borderBottom: "1px solid var(--brand-outline-variant)",
                    }}>
                    <div>
                      <h4
                        className="font-heading font-bold text-base"
                        style={{ color: "var(--brand-on-surface)" }}>
                        {group.name}
                      </h4>
                      <p
                        className="text-xs mt-0.5"
                        style={{ color: "var(--brand-secondary-text)" }}>
                        Add extras (optional)
                      </p>
                    </div>
                  </div>

                  <div
                    className="space-y-2"
                    role="radiogroup"
                    aria-label={group.name}>
                    {group.options.map((opt) => (
                      <ModifierRow
                        key={opt.id}
                        option={opt}
                        isSelected={selectedOptions[group.id] === opt.id}
                        onSelect={() => handleOptionSelect(group.id, opt.id)}
                        groupId={group.id}
                      />
                    ))}
                  </div>
                </section>
              ))}

              {/* No modifiers at all */}
              {groups.length === 0 && (
                <p
                  className="text-sm"
                  style={{ color: "var(--brand-secondary-text)" }}>
                  No additional options for this item.
                </p>
              )}
            </div>
          </div>

          {/* ── Sticky bottom bar ── */}
          <div
            className="shrink-0 px-5 py-4"
            style={{
              borderTop: "1px solid var(--glass-border)",
              background: "var(--brand-surface)",
            }}>
            {/* Required-not-met helper */}
            {!allRequiredMet && requiredGroups.length > 0 && (
              <p
                className="text-xs text-center mb-3 font-medium"
                style={{ color: "var(--brand-secondary-text)" }}>
                Choose a quantity to continue
              </p>
            )}

            <div className="flex items-center gap-3">
              {/* Quantity stepper */}
              <div
                className="flex items-center gap-3 rounded-xl px-4 py-2.5"
                style={{ background: "var(--brand-surface-high)" }}>
                <button
                  type="button"
                  aria-label="Decrease quantity"
                  disabled={quantity <= 1}
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  className="
                    h-7 w-7 rounded-full flex items-center justify-center
                    font-bold text-lg transition-colors duration-150
                    disabled:opacity-30
                    hover:bg-[var(--brand-surface-highest)]
                  "
                  style={{ color: "var(--brand-on-surface)" }}>
                  −
                </button>
                <span
                  className="w-5 text-center font-bold tabular-nums text-sm"
                  style={{ color: "var(--brand-on-surface)" }}
                  aria-live="polite"
                  aria-label={`Quantity: ${quantity}`}>
                  {quantity}
                </span>
                <button
                  type="button"
                  aria-label="Increase quantity"
                  onClick={() => setQuantity((q) => q + 1)}
                  className="
                    h-7 w-7 rounded-full flex items-center justify-center
                    font-bold text-lg transition-colors duration-150
                    hover:bg-[var(--brand-surface-highest)]
                  "
                  style={{ color: "var(--brand-on-surface)" }}>
                  +
                </button>
              </div>

              {/* Add to Cart CTA */}
              <button
                type="button"
                disabled={!allRequiredMet || !isAvailable}
                onClick={handleAddToCart}
                className="
                  flex-1 flex items-center justify-between
                  h-12 px-5 rounded-xl
                  font-bold text-sm
                  transition-all duration-200
                  hover:opacity-90 active:scale-[0.98]
                  disabled:opacity-40 disabled:cursor-not-allowed
                  focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-primary)]
                "
                style={
                  !isAvailable
                    ? {
                        background: "var(--brand-surface-high)",
                        color: "var(--brand-secondary-text)",
                      }
                    : {
                        background: "var(--brand-primary)",
                        color: "var(--brand-on-primary)",
                      }
                }
                aria-label={
                  !isAvailable
                    ? "Sold Out Today"
                    : `Add to Cart — ₦${liveTotal.toLocaleString()}`
                }>
                <span>{!isAvailable ? "Sold Out Today" : "Add to Cart"}</span>
                {isAvailable && (
                  <span className="font-black tabular-nums">
                    ₦{liveTotal.toLocaleString()}
                  </span>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
};
