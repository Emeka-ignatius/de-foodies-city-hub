"use client";

import React, { useEffect, useState } from "react";
import type { FulfillmentStatus } from "@prisma/client";
import { advanceOrderStatusAction } from "@/actions/kitchen";

export interface KitchenOrderFeedItem {
  id: string;
  orderNumber: string;
  status: "AWAITING_PAYMENT" | "CONFIRMED" | "PREPARING" | "READY" | "OUT_FOR_DELIVERY" | "DELIVERED" | "CANCELLED";
  totalAmount: string;
  createdAt: string;
  itemsCount: number;
}

const NEXT_STATUS: Partial<Record<KitchenOrderFeedItem["status"], KitchenOrderFeedItem["status"]>> = {
  CONFIRMED: "PREPARING",
  PREPARING: "READY",
};

const VISIBLE = new Set(["CONFIRMED", "PREPARING", "READY", "OUT_FOR_DELIVERY"]);

export const KitchenLiveFeed: React.FC<{ initialOrders?: KitchenOrderFeedItem[] }> = ({
  initialOrders = [],
}) => {
  const [orders, setOrders] = useState<KitchenOrderFeedItem[]>(initialOrders);
  const [isConnected, setIsConnected] = useState<boolean>(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const es = new EventSource("/api/kitchen/stream");

    es.onopen = () => setIsConnected(true);

    es.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        if (!data?.orderNumber) return;
        setOrders((prev) => {
          const rest = prev.filter((o) => o.id !== data.orderId);
          if (!VISIBLE.has(data.status)) return rest;
          const item: KitchenOrderFeedItem = {
            id: data.orderId,
            orderNumber: data.orderNumber,
            status: data.status,
            totalAmount: data.totalAmount,
            createdAt: data.createdAt,
            itemsCount: data.itemsCount,
          };
          // keep oldest-first ordering for a FIFO kitchen queue
          return [...rest, item].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
        });
      } catch {
        // connected / heartbeat frames
      }
    };

    es.onerror = () => setIsConnected(false);

    return () => es.close();
  }, []);

  const advanceOrderStatus = async (ord: KitchenOrderFeedItem) => {
    const to = NEXT_STATUS[ord.status];
    if (!to) return;
    setBusyId(ord.id);
    setError(null);
    try {
      // UI updates when the SSE event for this change arrives.
      await advanceOrderStatusAction(ord.id, to as FulfillmentStatus);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update order");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="rounded-2xl border border-neutral-800 bg-neutral-900/40 p-6">
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <h3 className="text-xl font-extrabold text-white">🔥 Live Kitchen Stream (SSE)</h3>
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold ${
              isConnected
                ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/30"
                : "bg-[#CCC460]/10 text-[#CCC460] border border-[#CCC460]/30"
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                isConnected ? "bg-emerald-400 animate-pulse" : "bg-[#CCC460]"
              }`}
            />
            {isConnected ? "Live" : "Reconnecting…"}
          </span>
        </div>
        <span className="text-xs text-neutral-400 font-semibold">
          Active Kitchen Queue: {orders.length}
        </span>
      </div>

      {error && <p className="mb-4 text-sm text-red-400">{error}</p>}
      {orders.length === 0 && (
        <p className="text-sm text-neutral-500">No active orders. New paid orders appear here instantly.</p>
      )}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {orders.map((ord) => (
          <div
            key={ord.id}
            className="rounded-xl border border-neutral-800 bg-neutral-900 p-5 flex flex-col justify-between"
          >
            <div>
              <div className="flex items-center justify-between mb-3">
                <span className="font-extrabold text-white text-base">#{ord.orderNumber}</span>
                <span
                  className={`px-3 py-1 rounded-full text-xs font-extrabold uppercase ${
                    ord.status === "CONFIRMED"
                      ? "bg-[#D1B3FF] text-[#121212]"
                      : ord.status === "PREPARING"
                      ? "bg-blue-500/20 text-blue-400 border border-blue-500/30"
                      : "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"
                  }`}
                >
                  {ord.status}
                </span>
              </div>

              <div className="text-sm text-neutral-300 space-y-1">
                <p>
                  Items: <span className="font-bold text-white">{ord.itemsCount} dishes</span>
                </p>
                <p>
                  Total: <span className="font-bold text-[#D1B3FF]">₦{ord.totalAmount}</span>
                </p>
                <p className="text-xs text-neutral-500">Received at {new Date(ord.createdAt).toLocaleTimeString()}</p>
              </div>
            </div>

            {NEXT_STATUS[ord.status] && (
              <button
                type="button"
                disabled={busyId === ord.id}
                onClick={() => advanceOrderStatus(ord)}
                className="mt-5 w-full py-2.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 disabled:opacity-50 text-white font-bold text-xs uppercase tracking-wider transition-colors border border-neutral-700"
              >
                {ord.status === "CONFIRMED" ? "Mark Preparing →" : "Mark Ready →"}
              </button>
            )}
            {ord.status === "READY" && (
              <p className="mt-5 text-xs text-neutral-500 text-center">Waiting for pickup / delivery agent</p>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};
