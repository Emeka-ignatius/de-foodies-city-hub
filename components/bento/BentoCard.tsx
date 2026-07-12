"use client";

import React from "react";

export interface BentoMenuItem {
  id: string;
  title: string;
  description: string | null;
  basePrice: string;
  imageUrl: string | null;
  isAvailable: boolean;
  isFeatured: boolean;
  isCombo: boolean;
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
  onSelect?: (item: BentoMenuItem) => void;
  className?: string;
}

export const BentoCard: React.FC<BentoCardProps> = ({
  item,
  isBranchActive = true,
  onSelect,
  className = "",
}) => {
  const isAvailable = item.isAvailable && isBranchActive;
  const isLargeCard = item.isFeatured || item.isCombo;

  return (
    <div
      data-bento-card
      className={`group relative overflow-hidden rounded-2xl border transition-all duration-300 flex flex-col justify-between p-6 ${
        isLargeCard
          ? "col-span-1 md:col-span-2 row-span-2 bg-gradient-to-br from-neutral-900/95 via-neutral-900/85 to-neutral-950/95 border-amber-500/30 hover:border-amber-400/60 shadow-lg shadow-amber-500/5"
          : "col-span-1 bg-neutral-900/80 backdrop-blur-md border-neutral-800/80 hover:border-neutral-700 hover:shadow-md"
      } ${
        !isAvailable
          ? "opacity-60 grayscale cursor-not-allowed border-neutral-800/40"
          : "cursor-pointer"
      } ${className}`}
      onClick={() => {
        if (isAvailable && onSelect) {
          onSelect(item);
        }
      }}
    >
      {/* Background Subtle Glow / Image Overlay */}
      <div className="absolute inset-0 bg-gradient-to-t from-neutral-950 via-neutral-950/40 to-transparent pointer-events-none z-0" />

      {/* Top Header Row with High-Contrast WCAG AA Badges */}
      <div className="relative z-10 flex items-start justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {item.isCombo && (
            <span className="bg-amber-400 text-neutral-950 font-semibold px-2.5 py-1 rounded-full text-xs tracking-wide uppercase shadow-sm">
              Combo Deal
            </span>
          )}
          {item.isFeatured && !item.isCombo && (
            <span className="bg-emerald-400 text-neutral-950 font-semibold px-2.5 py-1 rounded-full text-xs tracking-wide uppercase shadow-sm">
              Chef&apos;s Special
            </span>
          )}
          <span className="bg-neutral-800/90 text-neutral-200 border border-neutral-700/60 font-medium px-2.5 py-1 rounded-full text-xs">
            {item.category.name}
          </span>
        </div>

        {!isAvailable && (
          <span className="bg-neutral-800 text-neutral-300 border border-neutral-700 font-semibold px-3 py-1 rounded-full text-xs tracking-wide uppercase">
            Unavailable
          </span>
        )}
      </div>

      {/* Content Area */}
      <div className="relative z-10 mt-6 flex-1 flex flex-col justify-end">
        <h3
          className={`font-bold tracking-tight text-white transition-colors group-hover:text-amber-400 ${
            isLargeCard ? "text-2xl md:text-3xl" : "text-xl"
          }`}
        >
          {item.title}
        </h3>

        {item.description && (
          <p className="mt-2 text-sm text-neutral-400 line-clamp-2 leading-relaxed">
            {item.description}
          </p>
        )}

        <div className="mt-5 flex items-center justify-between pt-4 border-t border-neutral-800/80">
          <div>
            <span className="text-xs uppercase tracking-wider text-neutral-400 font-medium">
              Price
            </span>
            <div className="text-xl font-extrabold text-amber-400">
              ₦{Number(item.basePrice).toLocaleString()}
            </div>
          </div>

          <button
            type="button"
            disabled={!isAvailable}
            className={`px-4 py-2.5 rounded-xl font-semibold text-sm transition-all duration-200 flex items-center gap-2 ${
              !isAvailable
                ? "bg-neutral-800 text-neutral-500 cursor-not-allowed"
                : "bg-amber-400 hover:bg-amber-300 text-neutral-950 shadow-md shadow-amber-400/20 active:scale-95"
            }`}
            onClick={(e) => {
              e.stopPropagation();
              if (isAvailable && onSelect) {
                onSelect(item);
              }
            }}
          >
            {!isAvailable ? (
              "Unavailable"
            ) : item.isCombo ? (
              <>
                <span>Quick Pick</span>
                <span aria-hidden="true">→</span>
              </>
            ) : (
              <>
                <span>Add to Cart</span>
                <span aria-hidden="true">+</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
