"use client";

import React, { useState, useEffect, useRef } from "react";
import { ITrackingOrderSnapshot, TrackingStatusStep } from "@/lib/types";
import { OrderConfirmationHeader } from "./OrderConfirmationHeader";
import { StatusTracker } from "./StatusTracker";
import { ItemizedReceipt } from "./ItemizedReceipt";
import { SupportLink } from "./SupportLink";

const POLL_MS = 8000;
const TERMINAL: TrackingStatusStep[] = ["delivered", "cancelled"];

export const TrackingClient: React.FC<{ initialSnapshot: ITrackingOrderSnapshot; guestToken?: string }> = ({
  initialSnapshot,
  guestToken,
}) => {
  const [snapshot, setSnapshot] = useState<ITrackingOrderSnapshot>(initialSnapshot);
  const [justUpdated, setJustUpdated] = useState(false);
  const lastStatus = useRef(initialSnapshot.status);

  // Live status: poll the order API until the order reaches a terminal state.
  useEffect(() => {
    if (TERMINAL.includes(snapshot.status)) return;
    const timer = setInterval(async () => {
      try {
        const q = guestToken ? `?t=${encodeURIComponent(guestToken)}` : "";
        const res = await fetch(`/api/orders/${encodeURIComponent(initialSnapshot.orderNumber)}${q}`, {
          cache: "no-store",
        });
        if (!res.ok) return;
        const next: ITrackingOrderSnapshot = await res.json();
        if (next.status !== lastStatus.current) {
          lastStatus.current = next.status;
          setJustUpdated(true);
          setTimeout(() => setJustUpdated(false), 4000);
        }
        setSnapshot((prev) => ({ ...prev, ...next, placedAt: prev.placedAt }));
      } catch {
        // transient network error — try again next tick
      }
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [initialSnapshot.orderNumber, snapshot.status, guestToken]);

  return (
    <div className="min-h-screen py-10 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto space-y-8">
      {/* ── 1. Order Confirmation Header ── */}
      <OrderConfirmationHeader
        orderNumber={snapshot.orderNumber}
        placedAt={snapshot.placedAt}
        fulfillmentType={snapshot.fulfillmentType}
        fulfillmentDetails={snapshot.fulfillmentDetails}
      />

      {/* ── 2 & 3. Main Two-Column Layout (Desktop) / Stacked (Mobile) ── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Column: Status Tracker (8 columns on large screens) */}
        <div className="lg:col-span-7 xl:col-span-8 space-y-8">
          <StatusTracker
            fulfillmentType={snapshot.fulfillmentType}
            currentStatus={snapshot.status}
            estimatedMinutesRemaining={snapshot.estimatedMinutesRemaining}
            isDelayed={snapshot.isDelayed}
            delayMessage={snapshot.delayMessage}
            cancellationReason={snapshot.cancellationReason}
            justUpdated={justUpdated}
            readyText={snapshot.readyText}
            scheduledText={snapshot.scheduledText}
            etaMinutes={snapshot.etaMinutes}
            etaMaxMinutes={snapshot.etaMaxMinutes}
            map={snapshot.map}
            courier={snapshot.courier}
          />
        </div>

        {/* Right Column: Immutable Receipt (4/5 columns on large screens) */}
        <div className="lg:col-span-5 xl:col-span-4 sticky top-24">
          <ItemizedReceipt snapshot={snapshot} />
        </div>
      </div>

      {/* ── 4. Support Link Block ── */}
      <SupportLink orderNumber={snapshot.orderNumber} />
    </div>
  );
};
