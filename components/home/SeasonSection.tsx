"use client";

import React from "react";
import Image from "next/image";
import { BentoCard, type BentoMenuItem } from "@/components/bento/BentoCard";
import { MenuRow } from "@/components/bento/MenuRow";
import type { PublicSeason } from "@/lib/homepage-promos";

export const SEASON_ID = "season";

const Star = ({ size = 18, className = "" }: { size?: number; className?: string }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="#F29F05" className={className} aria-hidden="true">
    <path d="M12 2l2.9 6.26L22 9.27l-5.2 4.87L18.18 22 12 18.27 5.82 22 7.2 14.14 2 9.27l7.1-1.01L12 2z" />
  </svg>
);

export const scrollToSeason = () => document.getElementById(SEASON_ID)?.scrollIntoView({ behavior: "smooth", block: "start" });

/** "Christmas specials": the season's dishes, using the normal dish cards, cart and prices. */
export function SeasonSection({
  season,
  dishes,
  inCart,
  isBranchActive,
  onAdd,
  onSelect,
}: {
  season: PublicSeason;
  dishes: { item: BentoMenuItem; badge: string }[];
  inCart: Map<string, number>;
  isBranchActive: boolean;
  onAdd?: (item: BentoMenuItem) => void;
  onSelect?: (item: BentoMenuItem) => void;
}) {
  return (
    <section
      id={SEASON_ID}
      aria-labelledby={`${SEASON_ID}-h`}
      className="pf-season-dots scroll-mt-16 rounded-3xl border-2 md:border-0 p-4 md:p-7"
      style={{ background: "#f7eeea", borderColor: "#F29F05" }}
    >
      <div className="mb-4 md:mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <Star size={20} />
          <h2 id={`${SEASON_ID}-h`} className="font-heading font-black text-xl md:text-2xl tracking-tight" style={{ color: "#2a0505" }}>
            {season.title}
          </h2>
          {season.endsLabel && (
            <span className="rounded-full px-2.5 py-1 text-[11px] font-bold" style={{ background: "#590202", color: "#FFFFFF" }}>
              Here till {season.endsLabel}
            </span>
          )}
        </div>
        <span className="text-xs font-medium" style={{ color: "#6b4a47" }}>
          {dishes.length} {dishes.length === 1 ? "dish" : "dishes"}
        </span>
      </div>

      {/* Phones: compact rows, like the rest of the menu */}
      <div className="md:hidden flex flex-col gap-3">
        {dishes.map(({ item }) => (
          <MenuRow key={item.id} item={item} inCart={inCart.get(item.id) ?? 0} isBranchActive={isBranchActive} onAdd={onAdd} onSelect={onSelect} />
        ))}
      </div>

      <div className="hidden md:grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6 auto-rows-[minmax(380px,auto)]">
        {dishes.map(({ item, badge }) => (
          <div key={item.id} className="h-full">
            <BentoCard item={item} isBranchActive={isBranchActive} variant="standard" onSelect={onSelect} onAdd={onAdd} badge={badge} className="h-full" />
          </div>
        ))}
      </div>
    </section>
  );
}

/** The cream card beside "Event coming up?" in the featured grid, pointing to the season's section. */
export function SeasonBentoCard({ bento }: { bento: NonNullable<PublicSeason["bento"]> }) {
  return (
    <div
      data-bento-card
      className="col-span-1 md:col-span-2 row-span-1 relative overflow-hidden rounded-2xl flex items-center shadow-xl border-2"
      style={{ background: "#fff6e3", borderColor: "#F29F05" }}
    >
      <Star size={96} className="absolute -right-4 -top-5 opacity-30" />
      {bento.imageUrl && (
        <div className="absolute inset-y-0 right-0 w-[42%]" aria-hidden="true">
          <Image src={bento.imageUrl} alt="" fill sizes="(min-width: 1024px) 22vw, 40vw" className="object-contain p-4 drop-shadow-xl" />
        </div>
      )}
      <div className="relative z-10 max-w-[58%] p-6 sm:p-7">
        {bento.tag && (
          <span className="mb-2.5 inline-block rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-widest" style={{ background: "#590202", color: "#F29F05" }}>
            {bento.tag}
          </span>
        )}
        <h3 className="font-heading font-black text-xl sm:text-2xl leading-tight mb-1" style={{ color: "#2a0505" }}>
          {bento.title}
        </h3>
        {bento.text && (
          <p className="text-xs sm:text-sm mb-4 leading-relaxed" style={{ color: "#6b4a47" }}>
            {bento.text}
          </p>
        )}
        <button
          type="button"
          onClick={scrollToSeason}
          className="inline-flex h-11 items-center gap-1.5 rounded-full px-5 text-sm font-bold transition-transform hover:scale-105 active:scale-95"
          style={{ background: "#590202", color: "#FFFFFF" }}
        >
          {bento.ctaLabel} →
        </button>
      </div>
    </div>
  );
}
