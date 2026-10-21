"use client";

import React from "react";

export interface HeroSectionProps {
  branchName?: string;
  isBranchActive?: boolean;
}

export const HeroSection: React.FC<HeroSectionProps> = ({
  branchName = "De-Foodies City Hub",
  isBranchActive = true,
}) => {
  return (
    <section className="relative overflow-hidden pt-12 pb-16 px-4 sm:px-6 lg:px-8 border-b border-neutral-900">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_80%_80%_at_50%_-20%,rgba(209,179,255,0.12),rgba(255,255,255,0))] pointer-events-none" />

      <div className="max-w-4xl mx-auto text-center relative z-10">
        <div className="flex flex-wrap items-center justify-center gap-3 mb-6">
          {/* <span className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-[#D1B3FF]/10 border border-[#D1B3FF]/30 text-[#D1B3FF] text-xs font-bold uppercase tracking-wider">
            ✨ Fast-Path Bento Discovery
          </span> */}
          <span
            className={`inline-flex items-center gap-2 px-3.5 py-1 rounded-full text-xs font-bold uppercase tracking-wider border ${
              isBranchActive
                ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/30"
                : "bg-red-500/10 text-red-400 border-red-500/30"
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                isBranchActive ? "bg-emerald-400 animate-pulse" : "bg-red-500"
              }`}
            />
            {isBranchActive ? `${branchName}: Open Now` : `${branchName}: Closed`}
          </span>
        </div>

        <h2 className="text-4xl sm:text-6xl font-black tracking-tight leading-none text-white">
          Craving Premium City Hub <span className="text-[#D1B3FF]">Flavors?</span>
        </h2>
        <p className="mt-4 text-neutral-400 text-lg max-w-2xl mx-auto">
          Tap signature combos and chef specials to instantly customize your order with authoritative line-item snapshots and live kitchen tracking.
        </p>
      </div>
    </section>
  );
};
