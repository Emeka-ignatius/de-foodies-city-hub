"use client";

import React from "react";
import Image from "next/image";
import { startingPriceOf } from "@/lib/starting-price";

export interface BentoMenuItem {
  id: string;
  /** For the dish's own page, /menu/<slug> */
  slug?: string;
  title: string;
  description: string | null;
  basePrice: string;
  imageUrl: string | null;
  isAvailable: boolean;
  isFeatured: boolean;
  isCombo: boolean;
  prepTimeMinutes?: number | null;
  /** Pack charge set in the admin (empty = automatic, see constants/pricing.ts dishPack) */
  packFee?: number | null;
  unit?: string | null; // e.g. "Liter" | "Piece" | "Wrap" | "Portion" | "Plate" | "Combo"
  category: {
    name: string;
    slug: string;
  };
  modifierGroups?: {
    id: string;
    name: string;
    isRequired: boolean;
    options: {
      id: string;
      name: string;
      priceDelta: string;
    }[];
  }[];
}

export interface BentoCardProps {
  item: BentoMenuItem;
  isBranchActive?: boolean;
  /** Tapping the card itself: opens the dish's detail view */
  onSelect?: (item: BentoMenuItem) => void;
  /** The add (+) button: adds straight to the cart, or opens the choices when the dish has some */
  onAdd?: (item: BentoMenuItem) => void;
  /** "hero" = 2×2, "wide" = 2×1, "standard" = 1×1, "compact" = 1×1 text/icon */
  variant?: "hero" | "wide" | "standard" | "compact";
  className?: string;
  /** Replaces the usual badges, e.g. "CHRISTMAS" in the seasonal section (standard cards) */
  badge?: string;
}

function formatUnit(unit: string | null | undefined): string {
  if (!unit) return "";
  const map: Record<string, string> = {
    liter: "Liter",
    litre: "Liter",
    piece: "Piece",
    wrap: "Wrap",
    portion: "Portion",
    plate: "Plate",
    combo: "Combo",
  };
  return map[unit.toLowerCase()] ?? unit;
}

export const BentoCard: React.FC<BentoCardProps> = ({
  item,
  isBranchActive = true,
  onSelect,
  onAdd,
  variant = "standard",
  className = "",
  badge,
}) => {
  const isAvailable = item.isAvailable && isBranchActive;
  const isHero = variant === "hero";
  const isWide = variant === "wide";
  const isCompact = variant === "compact";

  // Same rule as the pre-order menu: only a dish with options (e.g. a combo) needs choosing first.
  const hasChoices = (item.modifierGroups ?? []).some((g) => g.options.length > 0);
  // What the dish costs at its cheapest (base + the cheapest pick of each required choice); "from" only when the choice changes the price
  const { price, from: priceVaries } = startingPriceOf(item);
  const addLabel = hasChoices ? `Choose options for ${item.title}` : `Add ${item.title} to cart`;
  const add = (e: React.MouseEvent) => {
    e.stopPropagation();
    (onAdd ?? onSelect)?.(item);
  };

  const handleClick = () => {
    if (isAvailable && onSelect) {
      onSelect(item);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if ((e.key === "Enter" || e.key === " ") && isAvailable && onSelect) {
      e.preventDefault();
      onSelect(item);
    }
  };

  // ── Dedicated Hero Card Layout (2×2 Bento Span) ──
  if (isHero) {
    return (
      <article
        data-bento-card
        data-variant="hero"
        role={isAvailable ? "button" : undefined}
        tabIndex={isAvailable ? 0 : undefined}
        aria-label={`${item.title}${!isAvailable ? " — Sold Out Today" : ""}`}
        onClick={handleClick}
        onKeyDown={handleKeyDown}
        className={`
          group relative overflow-hidden flex flex-col
          border rounded-3xl h-full transition-all duration-300
          focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-primary)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--brand-surface)]
          ${
            isAvailable
              ? "cursor-pointer hover:border-[var(--brand-primary)]/40 hover:shadow-[0_12px_40px_rgba(242,159,5,0.15)] hover:-translate-y-0.5"
              : "cursor-default grayscale-[0.85] opacity-75 pointer-events-none"
          }
          ${className}
        `}
        style={{
          background: "var(--brand-surface)",
          borderColor: "var(--glass-border)",
        }}
      >
        {/* ── Hero Photo Section (Flexible upper area to fill 2-row height gracefully) ── */}
        <div className="relative w-full flex-1 min-h-[280px] sm:min-h-[360px] overflow-hidden shrink-0">
          {item.imageUrl ? (
            <Image
              src={item.imageUrl}
              alt={item.title}
              fill
              className="object-cover transition-transform duration-700 group-hover:scale-105"
              sizes="(max-width: 768px) 100vw, 50vw"
              priority
            />
          ) : (
            <div
              className="absolute inset-0 flex items-center justify-center text-xs font-bold uppercase tracking-widest"
              style={{ background: "var(--brand-surface-high)", color: "var(--brand-secondary-text)" }}
              aria-label="No image available"
            >
              <span className="flex items-center gap-1.5 opacity-60">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <rect width="18" height="18" x="3" y="3" rx="2" ry="2" />
                  <circle cx="9" cy="9" r="2" />
                  <path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" />
                </svg>
                Photo Coming Soon
              </span>
            </div>
          )}

          {/* Smooth dark gradient blend from photo into the content box below */}
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                "linear-gradient(to bottom, rgba(0,0,0,0) 0%, rgba(0,0,0,0.04) 55%, var(--brand-surface) 100%)",
            }}
            aria-hidden="true"
          />

          {/* ── Top Badges Row ── */}
          <div className="absolute top-4 left-4 right-4 sm:top-5 sm:left-5 sm:right-5 flex items-center justify-between gap-2 pointer-events-none z-10">
            <div className="flex items-center gap-1.5 flex-wrap">
              {item.isCombo && (
                <span
                  className="text-xs font-black uppercase tracking-wider px-3.5 py-1.5 rounded-full shadow-md backdrop-blur-md"
                  style={{
                    background: "rgba(242,159,5, 0.95)",
                    color: "#2A0505",
                  }}
                >
                  Signature Combo
                </span>
              )}
              {item.isFeatured && !item.isCombo && (
                <span
                  className="text-xs font-black uppercase tracking-wider px-3 py-1.5 rounded-full shadow-md backdrop-blur-md"
                  style={{
                    background: "rgba(34, 197, 94, 0.95)",
                    color: "#052E16",
                  }}
                >
                  Popular
                </span>
              )}
            </div>

            {item.prepTimeMinutes && isAvailable && (
              <span
                className="flex items-center gap-1.5 text-xs font-bold rounded-full px-3 py-1.5 shadow-md backdrop-blur-md"
                style={{
                  background: "#CCC460",
                  color: "#1A1600",
                }}
              >
                ⏱ {item.prepTimeMinutes} mins
              </span>
            )}
          </div>

          {/* Sold-out overlay */}
          {!isAvailable && (
            <div
              className="absolute inset-0 flex items-center justify-center backdrop-blur-[2px] z-20"
              style={{ background: "rgba(18, 18, 18, 0.65)" }}
              aria-label="Sold Out Today"
            >
              <span
                className="text-sm font-black uppercase tracking-wider px-5 py-2.5 rounded-full shadow-lg"
                style={{
                  background: "#CCC460",
                  color: "#1A1600",
                  border: "1px solid rgba(26,22,0,0.2)",
                }}
              >
                Sold Out Today
              </span>
            </div>
          )}
        </div>

        {/* ── Hero Content Section (Spacious, moderate, balanced) ── */}
        <div className="flex flex-col shrink-0 p-6 sm:p-8 pt-2 sm:pt-3 gap-3 relative z-10">
          <div>
            <h3
              className="font-heading font-black text-2xl sm:text-3xl md:text-4xl leading-tight tracking-tight mb-2.5"
              style={{ color: "var(--brand-on-surface)" }}
            >
              {item.title}
            </h3>

            {item.description && (
              <p
                className="text-sm sm:text-base md:text-lg leading-relaxed line-clamp-3 max-w-2xl"
                style={{ color: "var(--brand-secondary-text)" }}
              >
                {item.description}
              </p>
            )}
          </div>

          {/* ── Hero Price & CTA Row ── */}
          <div
            className="mt-4 sm:mt-5 pt-5 flex items-center justify-between gap-4 flex-wrap"
            style={{ borderTop: "1px solid var(--brand-outline-variant)" }}
          >
            <div>
              <span
                className="text-xs font-bold uppercase tracking-wider block mb-0.5"
                style={{ color: "var(--brand-secondary-text)" }}
              >
                {priceVaries ? "from" : ""}
              </span>
              <div className="flex items-baseline gap-1.5">
                <span
                  className="font-heading font-black tabular-nums text-2xl sm:text-3xl leading-none"
                  style={{ color: "var(--brand-on-surface)" }}
                >
                  ₦{price.toLocaleString()}
                </span>
                {item.unit && (
                  <span
                    className="text-sm font-semibold"
                    style={{ color: "var(--brand-secondary-text)" }}
                  >
                    / {formatUnit(item.unit)}
                  </span>
                )}
              </div>
            </div>

            {/* Hero CTA Button */}
            {isAvailable ? (
              <button
                type="button"
                aria-label={addLabel}
                onClick={add}
                className="
                  inline-flex items-center gap-2.5 px-6 sm:px-7 py-3 sm:py-3.5 rounded-2xl text-sm sm:text-base font-bold
                  transition-all duration-200 hover:opacity-95 hover:scale-[1.03] active:scale-95 shadow-lg shrink-0
                  focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-primary)]
                "
                style={{
                  background: "var(--brand-primary)",
                  color: "var(--brand-on-primary)",
                }}
              >
                <span>{hasChoices ? "Choose +" : "Add to Cart +"}</span>
              </button>
            ) : (
              <span
                className="text-sm font-bold uppercase tracking-wider px-4 py-2 rounded-full shrink-0"
                style={{ background: "var(--brand-surface-high)", color: "var(--brand-secondary-text)" }}
              >
                Sold Out
              </span>
            )}
          </div>
        </div>
      </article>
    );
  }

  // ── Standard (1×1) & Compact (1×1 text/icon) Card Layouts ──
  return (
    <article
      data-bento-card
      data-variant={variant}
      role={isAvailable ? "button" : undefined}
      tabIndex={isAvailable ? 0 : undefined}
      aria-label={`${item.title}${!isAvailable ? " — Sold Out Today" : ""}`}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
      className={`
        group relative overflow-hidden flex flex-col
        border transition-all duration-300
        focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-primary)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--brand-surface)]
        ${
          isWide
            ? "rounded-2xl h-full min-h-[220px]"
            : isCompact
            ? "rounded-2xl h-full min-h-[240px] p-5 justify-between"
            : "rounded-2xl h-full min-h-[380px]"
        }
        ${
          isAvailable
            ? "cursor-pointer hover:border-[var(--brand-primary)]/40 hover:shadow-[0_8px_32px_rgba(242,159,5,0.12)] hover:-translate-y-0.5"
            : "cursor-default grayscale-[0.85] opacity-75 pointer-events-none"
        }
        ${className}
      `}
      style={{
        background: "var(--brand-surface)",
        borderColor: "var(--glass-border)",
      }}
    >
      {/* ── Compact Variant (Text + Cutlery Icon, no top photo) ── */}
      {isCompact ? (
        <>
          <div className="flex flex-col gap-2">
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center text-base"
              style={{
                background: "rgba(242,159,5, 0.15)",
                color: "var(--brand-primary)",
                border: "1px solid rgba(242,159,5, 0.2)",
              }}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2" />
                <path d="M7 2v20" />
                <path d="M21 15V2v0a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7" />
              </svg>
            </div>

            <h3
              className="font-heading font-bold text-base sm:text-lg leading-tight tracking-tight mt-1"
              style={{ color: "var(--brand-on-surface)" }}
            >
              {item.title}
            </h3>

            {item.description && (
              <p
                className="text-xs sm:text-sm leading-relaxed line-clamp-3"
                style={{ color: "var(--brand-secondary-text)" }}
              >
                {item.description}
              </p>
            )}
          </div>

          <div className="mt-auto pt-3 flex items-center justify-between">
            <div className="flex items-baseline gap-1">
              {priceVaries && (
                <span className="text-[10px] font-bold uppercase tracking-wider" style={{ color: "var(--brand-secondary-text)" }}>
                  from
                </span>
              )}
              <span
                className="font-heading font-black tabular-nums text-base sm:text-lg"
                style={{ color: "var(--brand-on-surface)" }}
              >
                ₦{price.toLocaleString()}
              </span>
              {item.unit && (
                <span
                  className="text-xs font-semibold"
                  style={{ color: "var(--brand-secondary-text)" }}
                >
                  / {formatUnit(item.unit)}
                </span>
              )}
            </div>

            <button
              type="button"
              aria-label={addLabel}
              onClick={add}
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center font-bold transition-all duration-200 hover:scale-105 active:scale-95 shadow-md"
              style={{
                background: "var(--brand-on-surface)",
                color: "#2A0505",
              }}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                <path d="M5 12h14" /><path d="M12 5v14" />
              </svg>
            </button>
          </div>
        </>
      ) : (
        <>
          {/* ── Photo Section (Standard & Wide) ── */}
          <div
            className={`
              relative w-full overflow-hidden shrink-0
              ${isWide ? "h-44" : "h-44 sm:h-48"}
            `}
          >
            {item.imageUrl ? (
              <Image
                src={item.imageUrl}
                alt={item.title}
                fill
                className="object-cover transition-transform duration-700 group-hover:scale-105"
                sizes="(max-width: 768px) 100vw, 25vw"
              />
            ) : (
              <div
                className="absolute inset-0 flex items-center justify-center text-xs font-bold uppercase tracking-widest"
                style={{ background: "var(--brand-surface-high)", color: "var(--brand-secondary-text)" }}
                aria-label="No image available"
              >
                <span className="flex items-center gap-1.5 opacity-60">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <rect width="18" height="18" x="3" y="3" rx="2" ry="2" />
                    <circle cx="9" cy="9" r="2" />
                    <path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" />
                  </svg>
                  Photo Coming Soon
                </span>
              </div>
            )}

            <div
              className="absolute inset-0 pointer-events-none"
              style={{ background: "linear-gradient(to bottom, rgba(0,0,0,0.04) 0%, rgba(0,0,0,0.06) 70%, rgba(0,0,0,0.12) 100%)" }}
              aria-hidden="true"
            />

            {/* ── Top Badges Row ── */}
            <div className="absolute top-3.5 left-3.5 right-3.5 flex items-center justify-between gap-2 pointer-events-none z-10">
              <div className="flex items-center gap-1.5 flex-wrap">
                {badge && (
                  <span className="text-[10px] font-bold uppercase tracking-wider px-3 py-1 rounded-full shadow-sm" style={{ background: "#590202", color: "#F29F05" }}>
                    {badge}
                  </span>
                )}
                {!badge && item.isCombo && (
                  <span
                    className="text-[10px] font-bold uppercase tracking-wider px-3 py-1 rounded-full shadow-sm backdrop-blur-md"
                    style={{
                      background: "rgba(242,159,5, 0.9)",
                      color: "#2A0505",
                    }}
                  >
                    Signature Combo
                  </span>
                )}
                {!badge && item.isFeatured && !item.isCombo && (
                  <span
                    className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full shadow-sm backdrop-blur-md"
                    style={{
                      background: "rgba(34, 197, 94, 0.9)",
                      color: "#052E16",
                    }}
                  >
                    Popular
                  </span>
                )}
              </div>

              {item.prepTimeMinutes && isAvailable && (
                <span
                  className="flex items-center gap-1 text-[10px] font-bold rounded-full px-2.5 py-1 shadow-sm backdrop-blur-md"
                  style={{
                    background: "#CCC460",
                    color: "#1A1600",
                  }}
                >
                  ⏱ {item.prepTimeMinutes} mins
                </span>
              )}
            </div>

            {/* Sold-out overlay */}
            {!isAvailable && (
              <div
                className="absolute inset-0 flex items-center justify-center backdrop-blur-[2px] z-20"
                style={{ background: "rgba(18, 18, 18, 0.65)" }}
                aria-label="Sold Out Today"
              >
                <span
                  className="text-xs font-black uppercase tracking-wider px-4 py-2 rounded-full shadow-lg"
                  style={{
                    background: "#CCC460",
                    color: "#1A1600",
                    border: "1px solid rgba(26,22,0,0.2)",
                  }}
                >
                  Sold Out Today
                </span>
              </div>
            )}
          </div>

          {/* ── Content Section ── */}
          <div className="flex flex-col flex-1 p-4 sm:p-5 gap-2 relative z-10">
            {/* Category chip */}
            <div className="flex items-center justify-between gap-2">
              <span
                className="text-[10px] font-bold uppercase tracking-widest"
                style={{ color: "var(--brand-secondary-text)" }}
              >
                {item.category.name}
              </span>
            </div>

            {/* Dish Name */}
            <h3
              className="font-heading font-bold text-base sm:text-lg leading-tight tracking-tight"
              style={{ color: "var(--brand-on-surface)" }}
            >
              {item.title}
            </h3>

            {/* Description */}
            {item.description && (
              <p
                className="text-xs sm:text-sm leading-relaxed line-clamp-2"
                style={{ color: "var(--brand-secondary-text)" }}
              >
                {item.description}
              </p>
            )}

            {/* ── Price & CTA Row ── */}
            <div
              className="mt-auto flex items-center justify-between pt-4"
              style={{ borderTop: "1px solid var(--brand-outline-variant)" }}
            >
              <div>
                <span
                  className="text-[11px] font-medium block mb-0.5 uppercase tracking-wider"
                  style={{ color: "var(--brand-secondary-text)" }}
                >
                  {priceVaries ? "from" : ""}
                </span>
                <div className="flex items-baseline gap-1">
                  <span
                    className="font-heading font-black tabular-nums leading-none text-lg"
                    style={{ color: "var(--brand-on-surface)" }}
                  >
                    ₦{price.toLocaleString()}
                  </span>
                  {item.unit && (
                    <span
                      className="text-xs font-semibold"
                      style={{ color: "var(--brand-secondary-text)" }}
                    >
                      / {formatUnit(item.unit)}
                    </span>
                  )}
                </div>
              </div>

              {/* CTA Button */}
              {isAvailable ? (
                <button
                  type="button"
                  aria-label={addLabel}
                  onClick={add}
                  className="
                    inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold
                    transition-all duration-200 hover:opacity-95 hover:scale-105 active:scale-95 shrink-0
                    focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-primary)]
                  "
                  style={{
                    background: "var(--brand-primary)",
                    color: "var(--brand-on-primary)",
                  }}
                >
                  <span>Add</span>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M5 12h14" /><path d="M12 5v14" />
                  </svg>
                </button>
              ) : (
                <span
                  className="text-xs font-bold uppercase tracking-wider px-3 py-1.5 rounded-full shrink-0"
                  style={{ background: "var(--brand-surface-high)", color: "var(--brand-secondary-text)" }}
                >
                  Sold Out
                </span>
              )}
            </div>
          </div>
        </>
      )}
    </article>
  );
};

