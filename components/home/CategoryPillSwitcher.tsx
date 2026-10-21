"use client";

import React from "react";

export const MENU_CATEGORIES = [
  { id: "ALL", label: "All Menu" },
  { id: "Soups & Stews", label: "Soups & Stews" },
  { id: "Rice Dishes", label: "Rice Dishes" },
  { id: "Swallow", label: "Swallow" },
  { id: "Proteins", label: "Proteins" },
  { id: "Sides", label: "Sides" },
  { id: "Drinks", label: "Drinks" },
  { id: "Combos & Feasts", label: "Combos & Feasts" },
] as const;

export type CategoryId = (typeof MENU_CATEGORIES)[number]["id"] | string;

export interface CategoryPillSwitcherProps {
  categories: { id: string; label: string }[];
  activeCategory: string;
  onCategoryChange: (id: string) => void;
}

export const CategoryPillSwitcher: React.FC<CategoryPillSwitcherProps> = ({
  categories,
  activeCategory,
  onCategoryChange,
}) => {
  return (
    <div className="w-full">
      <div className="max-w-7xl mx-auto px-5 lg:px-8">
        <div
          role="tablist"
          aria-label="Menu category filter"
          className="
            flex items-center gap-3 sm:gap-3.5
            overflow-x-auto no-scrollbar
            py-4 sm:py-5
          ">
          {categories.map((cat) => {
            const isActive = activeCategory === cat.id;
            return (
              <button
                key={cat.id}
                role="tab"
                type="button"
                aria-selected={isActive}
                onClick={() => onCategoryChange(cat.id)}
                className={`
                  shrink-0 px-3 sm:px-3 py-1.5 sm:py-1.5 rounded-xl text-sm  font-bold
                  transition-all duration-200 whitespace-nowrap tracking-wide
                  focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-primary)] focus-visible:ring-offset-2 focus-visible:ring-offset-[#120F17]
                  ${
                    isActive
                      ? "shadow-sm scale-[1.01]"
                      : "border hover:border-[var(--brand-primary)]/40 hover:text-white"
                  }
                `}
                style={
                  isActive
                    ? {
                        background: "var(--brand-primary)",
                        borderColor: "transparent",
                        color: "var(--brand-on-primary)",
                      }
                    : {
                        background: "#22202A",
                        borderColor: "rgba(255, 255, 255, 0.1)",
                        color: "#E5E2EC",
                      }
                }>
                {cat.label}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
