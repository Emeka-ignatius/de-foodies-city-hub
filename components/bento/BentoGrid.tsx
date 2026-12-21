"use client";

import React, { useRef, useMemo } from "react";
import Link from "next/link";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { BentoCard, BentoMenuItem } from "./BentoCard";
import { MenuRow } from "./MenuRow";
import { CategoryBar, categoryId } from "../preorder/CategoryBar";
import { useCart } from "@/lib/cart-store";
import { SkeletonBentoCard } from "./SkeletonBentoCard";
import { PrepTimeNote } from "@/components/PrepTimeNote";
import { PromoSlider } from "@/components/home/PromoSlider";
import { SeasonBentoCard, SeasonSection, scrollToSeason } from "@/components/home/SeasonSection";
import type { HomepagePromos, PublicSlide } from "@/lib/homepage-promos";
import { startingPriceOf } from "@/lib/starting-price";

gsap.registerPlugin(useGSAP);

export interface BentoGridProps {
  items: BentoMenuItem[];
  isBranchActive?: boolean;
  branchName?: string;
  isLoading?: boolean;
  onSelectItem?: (item: BentoMenuItem) => void;
  /** The add (+) buttons */
  onAddItem?: (item: BentoMenuItem) => void;
  /** Homepage promo slides and the live season (set in Admin → Promos & seasonal) */
  promos?: HomepagePromos;
}

const naira = (n: number) => `₦${n.toLocaleString("en-NG")}`;

/** Dishes grouped by category, in menu order (the dishes arrive already sorted). */
function groupByCategory(items: BentoMenuItem[]) {
  const map = new Map<string, BentoMenuItem[]>();
  for (const i of items) map.set(i.category.name, [...(map.get(i.category.name) ?? []), i]);
  return [...map.entries()];
}

export const BentoGrid: React.FC<BentoGridProps> = ({
  items,
  isBranchActive = true,
  branchName = "De-Foodies City Hub",
  isLoading = false,
  onSelectItem,
  onAddItem,
  promos,
}) => {
  const gridRef = useRef<HTMLDivElement>(null);
  const { items: cartItems } = useCart();

  const groups = useMemo(() => groupByCategory(items), [items]);
  const categories = useMemo(() => groups.map(([name]) => name), [groups]);
  const inCart = useMemo(() => {
    const m = new Map<string, number>();
    for (const c of cartItems) m.set(c.menuItemId, (m.get(c.menuItemId) ?? 0) + c.quantity);
    return m;
  }, [cartItems]);

  const byId = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);

  // The season's dishes that are on this menu, in the admin's order. No dishes = no season on the page.
  const season = promos?.season ?? null;
  const seasonDishes = useMemo(
    () => (season?.dishes ?? []).flatMap((d) => (byId.has(d.menuItemId) ? [{ item: byId.get(d.menuItemId)!, badge: d.badgeLabel }] : [])),
    [season, byId],
  );
  const seasonLive = !!season && seasonDishes.length > 0;

  // A dish slide's button only works if that dish is on the menu, so its slide shows only then.
  const slides = useMemo(
    () => (promos?.slides ?? []).filter((s) => s.ctaType !== "DISH" || !s.ctaTarget || byId.has(s.ctaTarget)),
    [promos, byId],
  );
  const slidePrice = (s: PublicSlide) => {
    if (s.priceLabel) return s.priceLabel;
    const dish = s.ctaType === "DISH" && s.ctaTarget ? byId.get(s.ctaTarget) : undefined;
    if (!dish) return null;
    const { price, from } = startingPriceOf(dish);
    return `${from ? "From " : ""}${naira(price)}`;
  };
  const slideCta = (s: PublicSlide) => {
    if (!s.ctaTarget) return;
    if (s.ctaType === "DISH") {
      const dish = byId.get(s.ctaTarget);
      if (dish) (onAddItem ?? onSelectItem)?.(dish);
    } else if (s.ctaType === "CATEGORY") {
      document.getElementById(categoryId(s.ctaTarget))?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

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

      {/* ── How long food takes: everything is cooked after the order ── */}
      {isBranchActive && <PrepTimeNote variant="strip" />}

      {/* ── Categories: pinned while scrolling, highlight the section you're in, tap to jump ── */}
      {(categories.length > 1 || seasonLive) && (
        <CategoryBar
          categories={categories}
          lead={seasonLive ? { label: season.chipLabel, onClick: scrollToSeason } : undefined}
          className="px-5 lg:px-[max(2rem,calc((100%-80rem)/2+2rem))] shadow-[0_1px_0_var(--glass-border)]"
        />
      )}

      {/* ── Ongoing promos: under the categories, above the featured dishes ── */}
      {slides.length > 0 && <PromoSlider slides={slides} autoplaySeconds={promos?.autoplaySeconds ?? 5} priceFor={slidePrice} onCta={slideCta} />}

      {/* ── Hero + Quick Picks Bento Section ── */}
      {/* Phones: the big featured cards are skipped (every dish is in the list below); keep catering one tap away */}
      <Link
        href="/catering"
        className="md:hidden mx-5 mt-4 flex items-center justify-between gap-3 rounded-2xl px-4 py-3"
        style={{ background: "var(--brand-surface-high)", color: "var(--brand-on-surface)" }}>
        <span className="text-sm">
          <span className="font-heading font-bold">Event coming up?</span>
          <span className="block text-xs" style={{ color: "var(--brand-secondary-text)" }}>Catering for weddings, offices and parties</span>
        </span>
        <span className="text-sm font-bold whitespace-nowrap" style={{ color: "var(--brand-primary)" }}>Catering →</span>
      </Link>

      <section
        aria-label="Featured dishes and combos"
        className="hidden md:block max-w-7xl mx-auto px-5 lg:px-8 pt-8 pb-6">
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
                  onAdd={onAddItem}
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
                  onAdd={onAddItem}
                  className="h-full"
                />
              </div>
            ))}

            {/* Catering Promo Block — 2×1 (Fills remaining grid slot if quick picks < 4, or sits alongside) */}
            <div
              className="theme-maroon col-span-1 md:col-span-2 row-span-1 relative overflow-hidden rounded-2xl flex items-center shadow-xl border border-white/10 group transition-all duration-300 hover:border-[var(--brand-primary)]/40"
              style={{
                background:
                  "linear-gradient(135deg, #8A1010 0%, #590202 60%, #2D0101 100%)",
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
                style={{ background: "linear-gradient(to right, rgba(45,1,1,0.95) 30%, rgba(45,1,1,0.6) 100%)" }}
                aria-hidden="true"
              />
              <div className="relative z-10 p-6 sm:p-7">
                <span
                  className="text-[10px] font-bold uppercase tracking-widest px-2.5 py-1 rounded-full mb-2.5 inline-block"
                  style={{
                    background: "rgba(242,159,5, 0.2)",
                    color: "var(--brand-primary)",
                    border: "1px solid rgba(242,159,5, 0.3)",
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
                  Trays of rice, proteins and made-to-order soups for your next gathering.
                </p>
                <Link
                  href="/catering"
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

            {/* The season's card fills the slot beside catering */}
            {seasonLive && season.bento && <SeasonBentoCard bento={season.bento} />}
          </div>
        )}
      </section>

      {/* ── The whole menu, one section per category (the category bar follows along) ── */}
      <div className="max-w-7xl mx-auto px-5 lg:px-8 pt-4 pb-16 space-y-10 md:space-y-14">
        {seasonLive && (
          <SeasonSection season={season} dishes={seasonDishes} inCart={inCart} isBranchActive={isBranchActive} onAdd={onAddItem} onSelect={onSelectItem} />
        )}
        {groups.map(([category, dishes]) => (
          <section key={category} id={categoryId(category)} className="scroll-mt-16" aria-labelledby={`${categoryId(category)}-h`}>
            <div className="flex items-baseline justify-between gap-3 mb-4 md:mb-6">
              <h2 id={`${categoryId(category)}-h`} className="font-heading font-black text-xl md:text-2xl tracking-tight" style={{ color: "var(--brand-on-surface)" }}>
                {category}
              </h2>
              <span className="text-xs font-medium" style={{ color: "var(--brand-secondary-text)" }}>
                {dishes.length} {dishes.length === 1 ? "dish" : "dishes"}
              </span>
            </div>

            {/* Phones: compact rows */}
            <div className="md:hidden flex flex-col gap-3">
              {dishes.map((item) => (
                <MenuRow key={item.id} item={item} inCart={inCart.get(item.id) ?? 0} isBranchActive={isBranchActive} onAdd={onAddItem} onSelect={onSelectItem} />
              ))}
            </div>

            {/* Tablet and desktop: photo cards */}
            <div className="hidden md:grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6 sm:gap-7 auto-rows-[minmax(380px,auto)]">
              {dishes.map((item) => (
                <div key={item.id} className="h-full">
                  <BentoCard item={item} isBranchActive={isBranchActive} variant="standard" onSelect={onSelectItem} onAdd={onAddItem} className="h-full" />
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
};
