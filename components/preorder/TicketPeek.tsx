"use client";

import React, { useRef } from "react";
import { naira } from "@/lib/whatsapp";

export interface PrintedLine {
  /** Changes on every tap, so the line "prints" again even for the same dish */
  n: number;
  title: string;
  price: number;
}

interface Props {
  count: number;
  total: number;
  lastPrinted: PrintedLine | null;
  /** Set once paid: the strip then leads back to the stamped receipt */
  paidLabel: string | null;
  onOpen: () => void;
}

/**
 * Phones only: the end of the receipt peeking up from the bottom of the screen. Each dish tapped prints a line
 * here, so the order reacts without leaving the menu. Tap it, or swipe up, to pull out the whole ticket.
 */
export function TicketPeek({ count, total, lastPrinted, paidLabel, onOpen }: Props) {
  const from = useRef<number | null>(null);

  return (
    <div className="lg:hidden fixed inset-x-0 bottom-0 z-20 pf-peek font-mono">
      <button
        type="button"
        onClick={onOpen}
        onTouchStart={(e) => {
          from.current = e.touches[0].clientY;
        }}
        onTouchEnd={(e) => {
          if (from.current !== null && from.current - e.changedTouches[0].clientY > 30) onOpen();
          from.current = null;
        }}
        className="block w-full text-left focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#F29F05]"
        style={{ touchAction: "none", color: "#3A0A0A" }}
        aria-label={paidLabel ? `View your receipt. ${paidLabel}` : `Open your ticket: ${count} item${count === 1 ? "" : "s"}, ${naira(total)}`}
      >
        <span className="pf-zigzag pf-zigzag-up block" aria-hidden="true" />
        <span className="block px-5 pt-1 pf-peek-pad" style={{ background: "#FBEFE6" }}>
          <span className="block h-5 overflow-hidden text-xs" aria-hidden="true">
            {paidLabel ? (
              <span className="block font-bold">PAID · {paidLabel}</span>
            ) : lastPrinted ? (
              <span key={lastPrinted.n} className="pf-print flex justify-between gap-3">
                <span className="truncate">+ {lastPrinted.title}</span>
                <span className="tabular-nums">{naira(lastPrinted.price)}</span>
              </span>
            ) : (
              <span className="block">Your ticket is waiting</span>
            )}
          </span>
          <span className="mt-1 flex items-center justify-between gap-3 border-t-2 border-dashed pt-2" style={{ borderColor: "rgba(58,10,10,.3)" }}>
            <span className="text-sm font-bold">
              {paidLabel ? (
                "Your receipt"
              ) : (
                <>
                  {count} item{count === 1 ? "" : "s"} · <span className="text-base font-black tabular-nums">{naira(total)}</span>
                </>
              )}
            </span>
            <span className="rounded-full px-4 py-2 font-heading text-sm font-black" style={{ background: "#590202", color: "#FBEFE6" }}>
              {paidLabel ? "View ▲" : "Open ticket ▲"}
            </span>
          </span>
        </span>
      </button>
    </div>
  );
}
