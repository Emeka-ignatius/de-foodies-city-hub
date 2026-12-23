"use client";

import React from "react";
import Image from "next/image";
import Link from "next/link";
import type { PublicSlide } from "@/lib/homepage-promos";

/** The three slide looks. Fixed colours (not theme variables), so the admin preview matches the homepage exactly. */
const THEMES = {
  MAROON: {
    background: "radial-gradient(circle at 72% 50%, #8A1010 0%, #590202 45%, #3f0101 100%)",
    text: "#FFFFFF",
    muted: "rgba(255,255,255,0.82)",
    tagBg: "#F29F05",
    tagText: "#2A0505",
    highlight: "#F29F05",
    ctaBg: "#F29F05",
    ctaText: "#2A0505",
    chipBorder: "#F29F05",
    chipText: "#FFFFFF",
    pillBg: "rgba(255,255,255,0.14)",
    pillText: "#FFFFFF",
  },
  BLUSH: {
    background: "#f6e1dc",
    text: "#2a0505",
    muted: "#6b4a47",
    tagBg: "#590202",
    tagText: "#FFFFFF",
    highlight: "#c27c00",
    ctaBg: "#590202",
    ctaText: "#FFFFFF",
    chipBorder: "#590202",
    chipText: "#590202",
    pillBg: "rgba(89,2,2,0.1)",
    pillText: "#590202",
  },
  GOLD: {
    background: "linear-gradient(135deg, #f7b52a 0%, #f29f05 60%, #e08e00 100%)",
    text: "#2a0505",
    muted: "rgba(42,5,5,0.78)",
    tagBg: "#590202",
    tagText: "#F29F05",
    highlight: "#590202",
    ctaBg: "#590202",
    ctaText: "#FFFFFF",
    chipBorder: "#590202",
    chipText: "#2a0505",
    pillBg: "rgba(89,2,2,0.12)",
    pillText: "#590202",
  },
} as const;

const CopyIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect width="13" height="13" x="9" y="9" rx="2" />
    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
  </svg>
);

export interface PromoSlideCardProps {
  slide: PublicSlide;
  /** The price to show: the slide's own, or its dish's price */
  price?: string | null;
  /** Dish and category buttons (links open by themselves) */
  onCta?: () => void;
  onCopyCode?: (code: string) => void;
  /** Admin preview: nothing is clickable */
  preview?: boolean;
  /** Loads the first slide's photo early (it's at the top of the page) */
  priority?: boolean;
  /** The button was used (for the visitor report) */
  onClickAny?: () => void;
}

export function PromoSlideCard({ slide, price, onCta, onCopyCode, preview = false, priority = false, onClickAny }: PromoSlideCardProps) {
  const t = THEMES[slide.theme];
  const isBlush = slide.theme === "BLUSH";
  const ctaClass = "inline-flex h-11 items-center gap-1 rounded-full px-5 text-sm font-extrabold whitespace-nowrap transition-transform hover:scale-[1.03] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2";
  const ctaStyle = { background: t.ctaBg, color: t.ctaText };
  const label = slide.ctaLabel ? `${slide.ctaLabel}${slide.ctaType === "DISH" ? "" : " →"}` : null;

  let cta: React.ReactNode = null;
  if (label) {
    if (preview) {
      cta = <span className={ctaClass} style={ctaStyle}>{label}</span>;
    } else if (slide.ctaType === "URL" && slide.ctaTarget) {
      cta = slide.ctaTarget.startsWith("/") ? (
        <Link href={slide.ctaTarget} onClick={onClickAny} className={ctaClass} style={ctaStyle}>{label}</Link>
      ) : (
        <a href={slide.ctaTarget} onClick={onClickAny} target="_blank" rel="noopener noreferrer" className={ctaClass} style={ctaStyle}>{label}</a>
      );
    } else {
      cta = (
        <button type="button" onClick={() => { onClickAny?.(); onCta?.(); }} className={ctaClass} style={ctaStyle}>
          {label}
        </button>
      );
    }
  }

  return (
    <div className="relative h-full w-full overflow-hidden rounded-3xl" style={{ background: t.background }}>
      {/* Photo: a cut-out dish on maroon and gold; a photo fading into the card on blush */}
      {slide.imageUrl && (
        <div className={`absolute inset-y-0 right-0 ${isBlush ? "w-1/2" : "w-[46%] md:w-[42%]"}`} aria-hidden="true">
          {!isBlush && <div className="absolute right-[-12%] top-1/2 aspect-square h-[115%] -translate-y-1/2 rounded-full" style={{ background: slide.theme === "MAROON" ? "rgba(242,159,5,0.08)" : "rgba(255,255,255,0.18)", border: slide.theme === "MAROON" ? "1px solid rgba(242,159,5,0.25)" : "none" }} />}
          <Image
            src={slide.imageUrl}
            alt=""
            fill
            sizes="(min-width: 768px) 40vw, 160px"
            priority={priority}
            className={isBlush ? "object-cover" : "object-contain p-3 md:p-6 drop-shadow-2xl"}
          />
          {isBlush && <div className="absolute inset-0" style={{ background: "linear-gradient(to right, #f6e1dc 0%, rgba(246,225,220,0.35) 30%, rgba(246,225,220,0) 60%)" }} />}
        </div>
      )}

      {slide.endsLabel && (
        <span className="absolute right-4 top-4 z-10 rounded-full px-3 py-1 text-[11px] font-bold" style={{ background: t.pillBg, color: t.pillText }}>
          Ends {slide.endsLabel}
        </span>
      )}

      <div className="relative z-10 flex h-full max-w-[64%] md:max-w-[55%] flex-col justify-center gap-2 md:gap-3 p-4 md:p-12">
        {slide.tag && (
          <span className="self-start rounded-full px-2.5 py-1 text-[9px] md:text-[11px] font-extrabold uppercase tracking-wider" style={{ background: t.tagBg, color: t.tagText }}>
            {slide.tag}
          </span>
        )}
        <h3 className="font-heading font-black leading-[1.05] text-xl md:text-[2.6rem] tracking-tight" style={{ color: t.text }}>
          {slide.headline}
          {slide.highlight && <span style={{ color: t.highlight }}> {slide.highlight}</span>}
        </h3>
        {slide.body && (
          <p className="hidden md:block text-sm leading-relaxed" style={{ color: t.muted }}>
            {slide.body}
          </p>
        )}
        <div className="mt-1 flex flex-wrap items-center gap-2 md:gap-3">
          {slide.code &&
            (preview ? (
              <span className="inline-flex h-9 md:h-11 items-center gap-2 rounded-lg border-2 border-dashed px-3 md:px-4 font-heading text-sm md:text-base font-black tracking-widest" style={{ borderColor: t.chipBorder, color: t.chipText }}>
                {slide.code} <CopyIcon />
              </span>
            ) : (
              <button
                type="button"
                onClick={() => onCopyCode?.(slide.code!)}
                aria-label={`Copy the code ${slide.code}`}
                className="inline-flex h-11 items-center gap-2 rounded-lg border-2 border-dashed px-3 md:px-4 font-heading text-sm md:text-base font-black tracking-widest focus-visible:outline-none focus-visible:ring-2"
                style={{ borderColor: t.chipBorder, color: t.chipText }}>
                {slide.code} <CopyIcon />
              </button>
            ))}
          {price && (
            <span className="font-heading text-xl md:text-3xl font-black" style={{ color: t.text }}>
              {price}
            </span>
          )}
          {cta}
        </div>
      </div>
    </div>
  );
}
