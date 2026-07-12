"use client";

import React, { useState } from "react";
import { BentoGrid } from "../bento/BentoGrid";
import { BentoMenuItem } from "../bento/BentoCard";

export interface HomeClientSectionProps {
  items: BentoMenuItem[];
  isBranchActive: boolean;
  branchName: string;
}

export const HomeClientSection: React.FC<HomeClientSectionProps> = ({
  items,
  isBranchActive,
  branchName,
}) => {
  const [selectedItem, setSelectedItem] = useState<BentoMenuItem | null>(null);

  return (
    <div>
      <BentoGrid
        items={items}
        isBranchActive={isBranchActive}
        branchName={branchName}
        onSelectItem={(item) => setSelectedItem(item)}
      />

      {/* Quick-Pick Customizer Preview Modal */}
      {selectedItem && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-in fade-in duration-200"
        >
          <div className="w-full max-w-md rounded-2xl bg-neutral-900 border border-neutral-800 p-6 shadow-2xl">
            <div className="flex items-start justify-between">
              <div>
                <span className="text-xs font-bold text-amber-400 uppercase tracking-wider block mb-1">
                  {selectedItem.category.name}
                </span>
                <h3 className="text-xl font-bold text-white">{selectedItem.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedItem(null)}
                className="rounded-full h-8 w-8 flex items-center justify-center bg-neutral-800 text-neutral-400 hover:text-white"
                aria-label="Close modal"
              >
                ✕
              </button>
            </div>
            <p className="mt-2 text-sm text-neutral-400">{selectedItem.description}</p>

            {/* Modifier Preview */}
            {selectedItem.modifierGroups && selectedItem.modifierGroups.length > 0 && (
              <div className="mt-4 space-y-3 border-t border-neutral-800 pt-4">
                <p className="text-xs font-bold text-neutral-300 uppercase tracking-wider">
                  Select Options
                </p>
                {selectedItem.modifierGroups.map((grp) => (
                  <div key={grp.id} className="text-sm">
                    <span className="text-neutral-400 font-medium">{grp.name}:</span>
                    <div className="mt-1.5 flex flex-wrap gap-2">
                      {grp.options.map((opt) => (
                        <span
                          key={opt.id}
                          className="px-3 py-1 rounded-lg bg-neutral-800 text-neutral-300 text-xs font-medium border border-neutral-700"
                        >
                          {opt.name}{" "}
                          {Number(opt.priceDelta) > 0 &&
                            `(+₦${Number(opt.priceDelta).toLocaleString()})`}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="mt-6 flex items-center justify-between border-t border-neutral-800 pt-4">
              <div>
                <span className="text-xs text-neutral-400 block">Authoritative Base Price</span>
                <span className="text-2xl font-extrabold text-amber-400">
                  ₦{Number(selectedItem.basePrice).toLocaleString()}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedItem(null)}
                className="bg-amber-400 text-neutral-950 font-bold px-6 py-2.5 rounded-xl hover:bg-amber-300 transition-colors shadow-lg shadow-amber-400/20"
              >
                Done Previewing
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
