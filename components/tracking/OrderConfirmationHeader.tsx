"use client";

import React from "react";
import { TrackingFulfillmentType } from "@/lib/types";

export interface OrderConfirmationHeaderProps {
  orderNumber: string;
  placedAt: string;
  fulfillmentType: TrackingFulfillmentType;
  fulfillmentDetails?: {
    address?: string;
    phone?: string;
    branch?: string;
    tableNumber?: string;
  };
}

export const OrderConfirmationHeader: React.FC<OrderConfirmationHeaderProps> = ({
  orderNumber,
  placedAt,
}) => {
  return (
    <div className="pb-2 text-left">
      {/* Headline exactly matching reference image */}
      <h1
        className="font-heading font-extrabold text-2xl sm:text-3xl lg:text-4xl tracking-tight leading-tight"
        style={{ color: "var(--brand-on-surface)" }}
      >
        Order Confirmed — we&apos;re on it!
      </h1>

      <div className="flex flex-wrap items-center gap-3 mt-2">
        {/* Prominent order number */}
        <span
          className="font-heading font-bold text-lg sm:text-xl tracking-wide"
          style={{ color: "var(--brand-primary)" }}
        >
          #{orderNumber}
        </span>

        {/* Placed on timestamp */}
        <span
          className="text-sm sm:text-base font-medium"
          style={{ color: "var(--brand-on-surface-muted)" }}
        >
          Placed on {placedAt}
        </span>
      </div>
    </div>
  );
};
