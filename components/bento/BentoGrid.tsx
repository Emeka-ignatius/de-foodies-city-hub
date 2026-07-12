"use client";

import React, { useState, useRef } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { BentoCard, BentoMenuItem } from "./BentoCard";

gsap.registerPlugin(useGSAP);

export interface BentoGridProps {
  items: BentoMenuItem[];
  isBranchActive?: boolean;
  branchName?: string;
  onSelectItem?: (item: BentoMenuItem) => void;
}

export const BentoGrid: React.FC<BentoGridProps> = ({
  items,
  isBranchActive = true,
  branchName = "De-Foodies City Hub",
  onSelectItem,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<string>("ALL");
  const gridRef = useRef<HTMLDivElement>(null);

  // Extract categories
  const categories = React.useMemo(() => {
    const cats = new Set<string>();
    items.forEach((item) => cats.add(item.category.name));
    return ["ALL", ...Array.from(cats)];
  }, [items]);

  const filteredItems = React.useMemo(() => {
    if (selectedCategory === "ALL") return items;
    return items.filter((item) => item.category.name === selectedCategory);
  }, [items, selectedCategory]);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();

      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.fromTo(
          "[data-bento-card]",
          { opacity: 0, y: 24, scale: 0.98 },
          {
            opacity: 1,
            y: 0,
            scale: 1,
            duration: 0.45,
            stagger: 0.08,
            ease: "power2.out",
            clearProps: "all",
          }
        );
      });

      mm.add("(prefers-reduced-motion: reduce)", () => {
        gsap.set("[data-bento-card]", { opacity: 1, y: 0, scale: 1 });
      });

      return () => mm.revert();
    },
    { scope: gridRef, dependencies: [selectedCategory, filteredItems] }
  );

  return (
    <div ref={gridRef} className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Branch Closed Top-Level Banner */}
      {!isBranchActive && (
        <div
          role="alert"
          className="mb-8 rounded-2xl bg-gradient-to-r from-red-950/80 via-neutral-900 to-red-950/80 border border-red-500/40 p-6 flex flex-col sm:flex-row items-center justify-between gap-4 shadow-xl"
        >
          <div className="flex items-center gap-4">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-red-500/20 text-red-400 font-bold text-xl">
              !
            </span>
            <div>
              <h2 className="text-lg font-bold text-white">
                {branchName} is Currently Closed
              </h2>
              <p className="text-sm text-neutral-300">
                This location is not accepting instant orders at the moment. You can still browse our menu catalog.
              </p>
            </div>
          </div>
          <span className="bg-red-500 text-neutral-950 font-extrabold px-4 py-1.5 rounded-full text-xs uppercase tracking-wider">
            Closed for Ordering
          </span>
        </div>
      )}

      {/* Category Filter Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-4 mb-8 no-scrollbar">
        {categories.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setSelectedCategory(cat)}
            className={`px-5 py-2.5 rounded-full text-sm font-semibold transition-all duration-200 whitespace-nowrap ${
              selectedCategory === cat
                ? "bg-amber-400 text-neutral-950 shadow-md shadow-amber-400/20"
                : "bg-neutral-900/80 text-neutral-300 hover:bg-neutral-800 border border-neutral-800"
            }`}
          >
            {cat === "ALL" ? "All Items" : cat}
          </button>
        ))}
      </div>

      {/* Bento Grid layout or Empty State */}
      {filteredItems.length === 0 ? (
        <div className="rounded-2xl border border-neutral-800/80 bg-neutral-900/40 p-16 text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-neutral-800 text-neutral-400 text-2xl font-bold mb-4">
            🍽️
          </div>
          <h3 className="text-xl font-bold text-white">No items found</h3>
          <p className="mt-2 text-sm text-neutral-400 max-w-md mx-auto">
            There are currently no menu items matching this category. Please select another category or check back soon.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-6 auto-rows-[240px]">
          {filteredItems.map((item) => (
            <BentoCard
              key={item.id}
              item={item}
              isBranchActive={isBranchActive}
              onSelect={onSelectItem}
            />
          ))}
        </div>
      )}
    </div>
  );
};
