"use client";

import React, { useState, useRef, useMemo, useCallback } from "react";
import Link from "next/link";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { BentoCard, BentoMenuItem } from "./BentoCard";
import { CategoryPillSwitcher, MENU_CATEGORIES } from "../home/CategoryPillSwitcher";
import { SkeletonBentoCard } from "./SkeletonBentoCard";

gsap.registerPlugin(useGSAP);

export interface BentoGridProps {
  items: BentoMenuItem[];
  isBranchActive?: boolean;
  branchName?: string;
  isLoading?: boolean;
  onSelectItem?: (item: BentoMenuItem) => void;
}

/** Extract and order categories from menu structure following exact brand specification */
function buildCategories(items: BentoMenuItem[]) {
  const seen = new Set<string>();
  const predefinedOrder = MENU_CATEGORIES.map((c) => c.label);
  const cats: { id: string; label: string }[] = [
    { id: "ALL", label: "All Menu" },
  ];

  // Include all predefined menu categories in exact order for UI consistency
  for (const label of predefinedOrder) {
    if (label === "All Menu") continue;
    seen.add(label);
    cats.push({ id: label, label: label });
  }

  // Add any remaining dynamic categories not explicitly in predefined order
  for (const item of items) {
    if (!seen.has(item.category.name)) {
      seen.add(item.category.name);
      cats.push({ id: item.category.name, label: item.category.name });
    }
  }

  return cats;
}

export const BentoGrid: React.FC<BentoGridProps> = ({
  items,
  isBranchActive = true,
  branchName = "De-Foodies City Hub",
  isLoading = false,
  onSelectItem,
}) => {
  const [activeCategory, setActiveCategory] = useState("ALL");
  const gridRef = useRef<HTMLDivElement>(null);
  const exploreRef = useRef<HTMLDivElement>(null);

  const categories = useMemo(() => buildCategories(items), [items]);

  // Hero = first featured combo item or featured item
  const heroItem = useMemo(
    () => items.find((i) => i.isCombo || i.isFeatured) ?? items[0],
    [items],
  );

  const quickPickItems = useMemo(() => {
    if (!heroItem) return [];
    return items
      .filter((i) => i.id !== heroItem.id && (i.isFeatured || i.isCombo))
      .slice(0, 4);
  }, [items, heroItem]);

  const filteredExploreItems = useMemo(() => {
    const allExcludedIds = new Set([
      heroItem?.id,
      ...quickPickItems.map((i) => i.id),
    ]);
    const base = items.filter((i) => !allExcludedIds.has(i.id));
    if (activeCategory === "ALL") return base;
    return base.filter((i) => i.category.name === activeCategory);
  }, [items, heroItem, quickPickItems, activeCategory]);

  // Animate hero section on mount
  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.fromTo(
          "[data-bento-card]",
          { opacity: 0, y: 24 },
          {
            opacity: 1,
            y: 0,
            duration: 0.45,
            stagger: 0.06,
            ease: "power2.out",
            clearProps: "all",
          },
        );
      });
      mm.add("(prefers-reduced-motion: reduce)", () => {
        gsap.set("[data-bento-card]", { opacity: 1 });
      });
      return () => mm.revert();
    },
    { scope: gridRef, dependencies: [] },
  );

  // Animate explore grid on category change
  useGSAP(
    () => {
      if (!exploreRef.current) return;
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.fromTo(
          exploreRef.current!.querySelectorAll("[data-explore-card]"),
          { opacity: 0, y: 16 },
          {
            opacity: 1,
            y: 0,
            duration: 0.35,
            stagger: 0.04,
            ease: "power2.out",
            clearProps: "all",
          },
        );
      });
      mm.add("(prefers-reduced-motion: reduce)", () => {
        gsap.set(exploreRef.current!.querySelectorAll("[data-explore-card]"), {
          opacity: 1,
        });
      });
      return () => mm.revert();
    },
    { scope: exploreRef, dependencies: [filteredExploreItems, activeCategory] },
  );

  const handleCategoryChange = useCallback((id: string) => {
    setActiveCategory(id);
  }, []);

  if (isLoading) {
    return (
      <div className="w-full">
        {/* Skeleton pill row */}
        <div className="w-full">
          <div className="max-w-7xl mx-auto px-5 lg:px-8 py-4 flex gap-3 overflow-hidden">
            {Array.from({ length: 6 }).map((_, i) => (
              <div
                key={i}
                className="h-10 rounded-2xl animate-pulse shrink-0"
                style={{
                  width: `${85 + i * 16}px`,
                  background: "var(--brand-surface-high)",
                }}
              />
            ))}
          </div>
        </div>
        {/* Skeleton grid */}
        <div className="max-w-7xl mx-auto px-5 lg:px-8 py-8">
          <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-6 sm:gap-7 auto-rows-[minmax(380px,auto)]">
            <SkeletonBentoCard
              variant="hero"
              className="md:col-span-2 md:row-span-2"
            />
            <SkeletonBentoCard />
            <SkeletonBentoCard />
            <SkeletonBentoCard />
            <SkeletonBentoCard />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full" ref={gridRef}>
      {/* ── Branch Closed Banner (Full Width above grid per 01-home-menu-browse.md) ── */}
      {!isBranchActive && (
        <div
          role="alert"
          aria-live="assertive"
          className="mx-5 lg:mx-8 mt-6 rounded-2xl px-6 py-4 flex items-center gap-4 shadow-lg border"
          style={{
            background: "rgba(248,113,113,0.1)",
            borderColor: "rgba(248,113,113,0.35)",
          }}>
          <span
            className="h-11 w-11 shrink-0 rounded-full flex items-center justify-center text-lg font-black"
            style={{
              background: "rgba(248,113,113,0.2)",
              color: "var(--brand-error)",
            }}
            aria-hidden="true">
            !
          </span>
          <div>
            <p
              className="font-heading font-bold text-base"
              style={{ color: "var(--brand-on-surface)" }}>
              This location is currently closed for orders.
            </p>
            <p
              className="text-xs sm:text-sm mt-0.5"
              style={{ color: "var(--brand-secondary-text)" }}>
              Ordering is paused at {branchName}. You can still browse our complete menu below.
            </p>
          </div>
        </div>
      )}

      {/* ── Category Pills Switcher ── */}
      <CategoryPillSwitcher
        categories={categories}
        activeCategory={activeCategory}
        onCategoryChange={handleCategoryChange}
      />

      {/* ── Hero + Quick Picks Bento Section ── */}
      <section
        aria-label="Featured dishes and combos"
        className="max-w-7xl mx-auto px-5 lg:px-8 pt-8 pb-6">
        {items.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-6 sm:gap-7 auto-rows-[minmax(380px,auto)]">
            {/* Hero card — 2×2 */}
            {heroItem && (
              <div className="col-span-1 md:col-span-2 row-span-2">
                <BentoCard
                  item={heroItem}
                  isBranchActive={isBranchActive}
                  variant="hero"
                  onSelect={onSelectItem}
                  className="h-full"
                />
              </div>
            )}

            {/* Quick Pick cards — 1×1 each */}
            {quickPickItems.slice(0, 4).map((item) => (
              <div key={item.id} className="col-span-1 row-span-1">
                <BentoCard
                  item={item}
                  isBranchActive={isBranchActive}
                  variant="standard"
                  onSelect={onSelectItem}
                  className="h-full"
                />
              </div>
            ))}

            {/* Catering Promo Block — 2×1 (Fills remaining grid slot if quick picks < 4, or sits alongside) */}
            <div
              className="col-span-1 md:col-span-2 row-span-1 relative overflow-hidden rounded-2xl flex items-center shadow-xl border border-white/10 group transition-all duration-300 hover:border-[var(--brand-primary)]/40"
              style={{
                background:
                  "linear-gradient(135deg, #4A2580 0%, #2A144E 60%, #160B2B 100%)",
              }}
              data-bento-card
              aria-label="Event catering promotion">
              {/* decorative food image overlay */}
              <div
                className="absolute inset-0 opacity-25 transition-transform duration-700 group-hover:scale-105"
                style={{
                  backgroundImage: "url('https://images.unsplash.com/photo-1555244162-803834f70033?auto=format&fit=crop&w=800&q=80')",
                  backgroundSize: "cover",
                  backgroundPosition: "center",
                  mixBlendMode: "luminosity",
                }}
                aria-hidden="true"
              />
              <div
                className="absolute inset-0 pointer-events-none"
                style={{ background: "linear-gradient(to right, rgba(22,11,43,0.95) 30%, rgba(22,11,43,0.6) 100%)" }}
                aria-hidden="true"
              />
              <div className="relative z-10 p-6 sm:p-7">
                <span
                  className="text-[10px] font-bold uppercase tracking-widest px-2.5 py-1 rounded-full mb-2.5 inline-block"
                  style={{
                    background: "rgba(209, 179, 255, 0.2)",
                    color: "var(--brand-primary)",
                    border: "1px solid rgba(209, 179, 255, 0.3)",
                  }}>
                  Catering
                </span>
                <h3
                  className="font-heading font-black text-xl sm:text-2xl leading-tight mb-1"
                  style={{ color: "#FFFFFF" }}>
                  Event Coming Up?
                </h3>
                <p
                  className="text-xs sm:text-sm mb-4 max-w-sm leading-relaxed"
                  style={{ color: "rgba(255,255,255,0.8)" }}>
                  Liters of soup, trays of Ofada & Jollof rice, delivered hot for your next gathering.
                </p>
                <Link
                  href="/events"
                  className="
                    inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold
                    transition-all duration-200 hover:scale-105 active:scale-95 shadow-md
                  "
                  style={{
                    background: "var(--brand-primary)",
                    color: "var(--brand-on-primary)",
                  }}>
                  <span>View Catering Menu</span>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>
                  </svg>
                </Link>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* ── Explore Menu (Full Catalogue) ── */}
      <section
        aria-label="Explore menu"
        className="max-w-7xl mx-auto px-5 lg:px-8 pt-4 pb-16"
        ref={exploreRef}>
        {/* Section Header */}
        <div className="flex items-center justify-between mb-6 pt-4" style={{ borderTop: "1px solid var(--glass-border)" }}>
          <h2
            className="font-heading font-black text-2xl tracking-tight"
            style={{ color: "var(--brand-on-surface)" }}>
            Explore Menu
          </h2>
          <span className="text-xs font-medium px-3 py-1 rounded-full bg-[var(--brand-surface-high)] text-[var(--brand-secondary-text)]">
            {filteredExploreItems.length} {filteredExploreItems.length === 1 ? "dish" : "dishes"}
          </span>
        </div>

        {/* Empty filter state — exact copy per 01-home-menu-browse.md line 57 */}
        {filteredExploreItems.length === 0 ? (
          <div
            className="rounded-3xl p-16 text-center max-w-xl mx-auto my-6 border transition-all"
            style={{
              borderColor: "var(--brand-outline-variant)",
              background: "var(--brand-surface)",
            }}>
            <div className="w-14 h-14 rounded-full bg-[var(--brand-surface-high)] flex items-center justify-center mx-auto mb-4 text-[var(--brand-secondary-text)]">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>
              </svg>
            </div>
            <p
              className="font-heading font-bold text-lg mb-2"
              style={{ color: "var(--brand-on-surface)" }}>
              No dishes match this filter — reset to see everything
            </p>
            <p className="text-xs sm:text-sm text-[var(--brand-secondary-text)] mb-6">
              We couldn&apos;t find any items in this category right now.
            </p>
            <button
              type="button"
              onClick={() => setActiveCategory("ALL")}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl text-sm font-bold transition-all hover:scale-105 active:scale-95 shadow-md"
              style={{
                background: "var(--brand-primary)",
                color: "var(--brand-on-primary)",
              }}>
              <span>Reset Filter</span>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>
              </svg>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6 sm:gap-7 auto-rows-[minmax(380px,auto)]">
            {filteredExploreItems.map((item) => (
              <div key={item.id} data-explore-card className="h-full">
                <BentoCard
                  item={item}
                  isBranchActive={isBranchActive}
                  variant="standard"
                  onSelect={onSelectItem}
                  className="h-full"
                />
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
