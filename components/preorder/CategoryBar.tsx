"use client";

import React, { useEffect, useRef, useState } from "react";

import { categoryId } from "@/lib/category-id";

export { categoryId };

/**
 * Category buttons pinned to the top of the menu, highlighting the section you're scrolling through; tap one to
 * jump to it. `className` sets where it shows and its side padding (the pre-order page: phones only).
 */
export function CategoryBar({
  categories,
  className = "lg:hidden -mx-5 sm:-mx-8 px-5 sm:px-8",
  lead,
}: {
  categories: string[];
  className?: string;
  /** A gold chip at the front, e.g. "Christmas" while a season is live */
  lead?: { label: string; onClick: () => void };
}) {
  const [active, setActive] = useState(categories[0]);
  const barRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const scroller = barRef.current?.closest<HTMLElement>(".app-shell-content") ?? window;
    const onScroll = () => {
      let current = categories[0];
      for (const c of categories) {
        const el = document.getElementById(categoryId(c));
        if (el && el.getBoundingClientRect().top <= 120) current = c;
      }
      setActive(current);
    };
    scroller.addEventListener("scroll", onScroll, { passive: true });
    return () => scroller.removeEventListener("scroll", onScroll);
  }, [categories]);

  // Keep the highlighted button in view as the list of categories scrolls sideways.
  useEffect(() => {
    const bar = barRef.current;
    const chip = bar?.querySelector<HTMLElement>('[aria-current="true"]');
    if (bar && chip) bar.scrollTo({ left: chip.offsetLeft - 20, behavior: "smooth" });
  }, [active]);

  return (
    <nav
      ref={barRef}
      aria-label="Menu categories"
      className={`sticky top-0 z-10 py-2.5 flex gap-2 overflow-x-auto pf-no-scrollbar ${className}`}
      style={{ background: "var(--brand-bg)" }}
    >
      {lead && (
        <button
          type="button"
          onClick={lead.onClick}
          className="h-9 shrink-0 inline-flex items-center gap-1.5 rounded-full px-4 text-sm font-bold whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-primary)]"
          style={{ background: "#fff6e3", color: "#590202", border: "1.5px solid #F29F05" }}
        >
          <svg width="13" height="13" viewBox="0 0 24 24" fill="#F29F05" aria-hidden="true">
            <path d="M12 2l2.9 6.26L22 9.27l-5.2 4.87L18.18 22 12 18.27 5.82 22 7.2 14.14 2 9.27l7.1-1.01L12 2z" />
          </svg>
          {lead.label}
        </button>
      )}
      {categories.map((c) => (
        <button
          key={c}
          type="button"
          aria-current={c === active}
          onClick={() => document.getElementById(categoryId(c))?.scrollIntoView({ behavior: "smooth", block: "start" })}
          className="h-9 shrink-0 rounded-full px-4 text-sm font-bold whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-primary)]"
          style={
            c === active
              ? { background: "var(--brand-primary)", color: "var(--brand-on-primary)" }
              : { background: "var(--brand-surface)", color: "var(--brand-on-surface)", border: "1px solid var(--brand-outline-variant)" }
          }
        >
          {c}
        </button>
      ))}
    </nav>
  );
}
