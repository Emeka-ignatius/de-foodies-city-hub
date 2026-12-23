"use client";

import React, { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import type { PublicSlide } from "@/lib/homepage-promos";
import { saveCode } from "@/lib/visit-store";
import { footprint } from "@/lib/footprints";
import { PromoSlideCard } from "./PromoSlideCard";

const REDUCED = "(prefers-reduced-motion: reduce)";
function useReducedMotion() {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(REDUCED);
      m.addEventListener("change", cb);
      return () => m.removeEventListener("change", cb);
    },
    () => window.matchMedia(REDUCED).matches,
    () => true, // server: assume no motion, so nothing starts moving before the page knows
  );
}

const Arrow = ({ dir }: { dir: "prev" | "next" }) => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {dir === "prev" ? <path d="m15 18-6-6 6-6" /> : <path d="m9 18 6-6-6-6" />}
  </svg>
);

export interface PromoSliderProps {
  slides: PublicSlide[];
  autoplaySeconds: number;
  /** The price shown on a slide (its own, or its dish's) */
  priceFor: (slide: PublicSlide) => string | null;
  onCta: (slide: PublicSlide) => void;
}

/**
 * "Ongoing promos": wide cards with the next one peeking in. Moves on by itself every few seconds (the active dot
 * fills up as a timer), and stops while the customer hovers, focuses, or touches it, or prefers reduced motion.
 */
export function PromoSlider({ slides, autoplaySeconds, priceFor, onCta }: PromoSliderProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const [hover, setHover] = useState(false);
  const [focus, setFocus] = useState(false);
  const [touch, setTouch] = useState(false);
  const reduced = useReducedMotion();
  const count = slides.length;
  const autoplay = count > 1 && !reduced;
  const paused = hover || focus || touch;

  const slideEls = () => Array.from(trackRef.current?.querySelectorAll<HTMLElement>("[data-slide]") ?? []);

  const go = useCallback(
    (i: number) => {
      const target = slideEls()[((i % count) + count) % count];
      const track = trackRef.current;
      if (target && track) track.scrollTo({ left: target.offsetLeft, behavior: reduced ? "auto" : "smooth" });
    },
    [count, reduced],
  );

  // Which slide is in front, from where the track has scrolled to (arrows, dots, swipes and autoplay all scroll it).
  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    const onScroll = () => {
      const els = slideEls();
      let best = 0;
      els.forEach((el, n) => {
        if (Math.abs(el.offsetLeft - track.scrollLeft) < Math.abs(els[best].offsetLeft - track.scrollLeft)) best = n;
      });
      setIndex(best);
    };
    track.addEventListener("scroll", onScroll, { passive: true });
    return () => track.removeEventListener("scroll", onScroll);
  }, []);

  const copy = async (code: string) => {
    saveCode(code);
    footprint("code_copy", { label: code, path: window.location.pathname });
    try {
      await navigator.clipboard.writeText(code);
    } catch {
      // Some browsers block the clipboard; the code is still saved for checkout.
    }
    toast.success("Copied", { description: `${code} is saved too: we'll apply it at checkout.` });
  };

  if (count === 0) return null;

  return (
    <section
      aria-label="Ongoing promos"
      aria-roledescription="carousel"
      className="max-w-7xl mx-auto px-5 lg:px-8 pt-6 md:pt-8"
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      onFocus={() => setFocus(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFocus(false);
      }}
    >
      <div className="mb-3 md:mb-4 flex items-center justify-between gap-3">
        <h2 className="font-heading font-black text-xl md:text-2xl tracking-tight" style={{ color: "var(--brand-on-surface)" }}>
          Ongoing promos{" "}
          <span className="ml-1 align-middle font-body text-xs font-medium" style={{ color: "var(--brand-secondary-text)" }}>
            {index + 1} of {count} live
          </span>
        </h2>
        {count > 1 && (
          <div className="hidden md:flex gap-2">
            <button type="button" aria-label="Previous promo" onClick={() => go(index - 1)} className="h-11 w-11 rounded-full flex items-center justify-center border transition-colors hover:bg-black/5" style={{ borderColor: "rgba(89,2,2,.14)", color: "#590202" }}>
              <Arrow dir="prev" />
            </button>
            <button type="button" aria-label="Next promo" onClick={() => go(index + 1)} className="h-11 w-11 rounded-full flex items-center justify-center" style={{ background: "#590202", color: "#FFFFFF" }}>
              <Arrow dir="next" />
            </button>
          </div>
        )}
      </div>

      <div
        ref={trackRef}
        className="relative flex gap-3 md:gap-5 overflow-x-auto snap-x snap-mandatory pf-no-scrollbar"
        onTouchStart={() => setTouch(true)}
        onTouchEnd={() => setTouch(false)}
        onTouchCancel={() => setTouch(false)}
      >
        {slides.map((s, n) => (
          <div
            key={s.id}
            data-slide
            role="group"
            aria-roledescription="slide"
            aria-label={`${n + 1} of ${count}`}
            className="snap-start shrink-0 h-[224px] md:h-[320px] w-[min(322px,calc(100%-24px))] md:w-[80%]"
          >
            <PromoSlideCard slide={s} price={priceFor(s)} onCta={() => onCta(s)} onCopyCode={copy} onClickAny={() => footprint("slide_click", { label: s.headline, path: window.location.pathname })} priority={n === 0} />
          </div>
        ))}
        {/* Room after the last slide, so it can sit at the front like the others */}
        {count > 1 && <div aria-hidden="true" className="shrink-0 w-[calc(100%-min(322px,calc(100%-24px))-12px)] md:w-[calc(20%-20px)]" />}
      </div>

      {count > 1 && (
        <div className="mt-1 flex justify-center gap-1">
          {slides.map((s, n) => (
            <button key={s.id} type="button" aria-label={`Show promo ${n + 1}`} aria-current={n === index} onClick={() => go(n)} className="flex h-11 items-center px-1">
              <span className="relative block h-1.5 overflow-hidden rounded-full transition-all" style={{ width: n === index ? 48 : 20, background: "rgba(89,2,2,.14)" }}>
                {n === index && (
                  <span
                    // A new key restarts the timer whenever the front slide changes
                    key={`${index}-${autoplay}`}
                    className="absolute inset-0 origin-left rounded-full"
                    style={
                      autoplay
                        ? { background: "#590202", animation: `pf-promo-progress ${autoplaySeconds}s linear forwards`, animationPlayState: paused ? "paused" : "running" }
                        : { background: "#590202" }
                    }
                    onAnimationEnd={() => go(index + 1)}
                  />
                )}
              </span>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
