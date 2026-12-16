"use client";

import React from "react";
import Image from "next/image";
import { ITrackingOrderSnapshot } from "@/lib/types";

export interface ItemizedReceiptProps {
  snapshot: ITrackingOrderSnapshot;
}

const formatPrice = (amount: number): string => {
  return `₦${amount.toLocaleString("en-NG", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
};

export const ItemizedReceipt: React.FC<ItemizedReceiptProps> = ({
  snapshot,
}) => {
  return (
    <div
      className="theme-maroon rounded-2xl border border-[var(--glass-border)] shadow-xl overflow-hidden flex flex-col p-6 sm:p-8 text-left"
      style={{ background: "#680E0E" }}
    >
      {/* Receipt header matching exact UI */}
      <h3
        className="font-heading font-bold text-xl sm:text-2xl mb-6"
        style={{ color: "#FFFFFF" }}
      >
        Order Summary
      </h3>

      {/* Line Items List */}
      <div className="space-y-5 pb-6 border-b border-[var(--glass-border)] max-h-[440px] overflow-y-auto pr-1">
        {snapshot.items.map((item) => (
          <div
            key={item.id}
            className="flex items-center justify-between gap-4"
          >
            {/* Left side: thumbnail + info */}
            <div className="flex items-center gap-3.5 min-w-0">
              <div
                className="w-14 h-14 sm:w-16 sm:h-16 rounded-xl overflow-hidden shrink-0 relative border border-white/10"
                style={{ background: "rgba(255, 255, 255, 0.04)" }}
              >
                {item.imageUrl ? (
                  <Image
                    src={item.imageUrl}
                    alt={item.title}
                    fill
                    className="object-cover"
                    sizes="64px"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-2xl">
                    🍲
                  </div>
                )}
              </div>

              <div className="min-w-0 flex flex-col justify-center">
                <h4
                  className="font-bold text-sm sm:text-base truncate leading-snug"
                  style={{ color: "#FFFFFF" }}
                >
                  {item.title}
                </h4>

                {item.unit && (
                  <span
                    className="text-xs sm:text-sm mt-0.5"
                    style={{ color: "var(--brand-on-surface-muted)" }}
                  >
                    {item.unit}
                  </span>
                )}

                {/* Selected modifiers if any */}
                {item.selectedModifiers && item.selectedModifiers.length > 0 && (
                  <div className="mt-1 space-y-0.5">
                    {item.selectedModifiers.map((mod, index) => (
                      <div
                        key={`${mod.groupName}-${mod.optionName}-${index}`}
                        className="text-[11px] text-gray-400 leading-tight"
                      >
                        + {mod.optionName}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Line Total */}
            <div
              className="text-sm sm:text-base font-bold shrink-0 tabular-nums self-start sm:self-center pt-1 sm:pt-0"
              style={{ color: "#FFFFFF" }}
            >
              {formatPrice(item.lineTotal)}
            </div>
          </div>
        ))}
      </div>

      {/* Summary Financial Breakdown */}
      <div className="pt-6 space-y-3.5">
        <div className="flex items-center justify-between text-sm sm:text-base text-[var(--brand-on-surface-muted)]">
          <span>Subtotal</span>
          <span className="tabular-nums font-semibold text-white">
            {formatPrice(snapshot.subtotal)}
          </span>
        </div>

        {!!snapshot.discount && (
          <div className="flex items-center justify-between text-sm sm:text-base text-[var(--brand-on-surface-muted)]">
            <span>Discount{snapshot.promoCode ? ` (${snapshot.promoCode})` : ""}</span>
            <span className="tabular-nums font-semibold text-white">−{formatPrice(snapshot.discount)}</span>
          </div>
        )}

        {!!snapshot.packFee && (
          <div className="flex items-center justify-between text-sm sm:text-base text-[var(--brand-on-surface-muted)]">
            <span>Takeaway packs</span>
            <span className="tabular-nums font-semibold text-white">{formatPrice(snapshot.packFee)}</span>
          </div>
        )}

        <div className="flex items-center justify-between text-sm sm:text-base text-[var(--brand-on-surface-muted)]">
          <span>Delivery</span>
          <span className="tabular-nums font-semibold text-white">
            {snapshot.deliveryFee === 0
              ? "Free"
              : formatPrice(snapshot.deliveryFee)}
          </span>
        </div>

        <div className="flex items-center justify-between text-sm sm:text-base text-[var(--brand-on-surface-muted)]">
          <span>Taxes & Fees</span>
          <span className="tabular-nums font-semibold text-white">
            {formatPrice(snapshot.taxAndFees)}
          </span>
        </div>

        {/* Total line matching exact UI bold typography */}
        <div className="pt-4 mt-2 border-t border-[var(--glass-border)] flex items-center justify-between">
          <span
            className="font-heading font-bold text-xl sm:text-2xl"
            style={{ color: "#FFFFFF" }}
          >
            Total
          </span>
          <span
            className="font-heading font-black text-xl sm:text-2xl tabular-nums"
            style={{ color: "#FFFFFF" }}
          >
            {formatPrice(snapshot.total)}
          </span>
        </div>
      </div>
    </div>
  );
};
