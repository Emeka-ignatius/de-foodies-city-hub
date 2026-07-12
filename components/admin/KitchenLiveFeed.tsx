"use client";

import React, { useEffect, useState } from "react";

export interface KitchenOrderFeedItem {
  id: string;
  orderNumber: string;
  status: "CONFIRMED" | "PREPARING" | "READY" | "OUT_FOR_DELIVERY" | "DELIVERED" | "CANCELLED";
  totalAmount: string;
  createdAt: string;
  itemsCount: number;
}

export const KitchenLiveFeed: React.FC = () => {
  const [orders, setOrders] = useState<KitchenOrderFeedItem[]>([
    {
      id: "ord-101",
      orderNumber: "DF-88190",
      status: "CONFIRMED",
      totalAmount: "8500.00",
      createdAt: new Date().toLocaleTimeString(),
      itemsCount: 2,
    },
    {
      id: "ord-102",
      orderNumber: "DF-88191",
      status: "PREPARING",
      totalAmount: "11500.00",
      createdAt: new Date(Date.now() - 300000).toLocaleTimeString(),
      itemsCount: 1,
    },
  ]);
  const [isConnected, setIsConnected] = useState<boolean>(false);

  useEffect(() => {
    const es = new EventSource("/api/kitchen/stream");

    es.onopen = () => {
      setIsConnected(true);
    };

    es.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        if (data && data.orderNumber) {
          setOrders((prev) => [data, ...prev]);
        }
      } catch {
        // Heartbeat or non-json message
      }
    };

    es.onerror = () => {
      setIsConnected(false);
    };

    return () => {
      es.close();
    };
  }, []);

  const advanceOrderStatus = (orderId: string) => {
    setOrders((prev) =>
      prev.map((ord) => {
        if (ord.id !== orderId) return ord;
        const nextStatus =
          ord.status === "CONFIRMED"
            ? "PREPARING"
            : ord.status === "PREPARING"
            ? "READY"
            : ord.status === "READY"
            ? "OUT_FOR_DELIVERY"
            : ord.status;
        return { ...ord, status: nextStatus };
      })
    );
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
                : "bg-amber-400/10 text-amber-400 border border-amber-400/30"
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                isConnected ? "bg-emerald-400 animate-pulse" : "bg-amber-400"
              }`}
            />
            {isConnected ? "Connected to SSE" : "Polling Feed"}
          </span>
        </div>
        <span className="text-xs text-neutral-400 font-semibold">
          Active Kitchen Queue: {orders.length}
        </span>
      </div>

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
                      ? "bg-amber-400 text-neutral-950"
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
                  Total: <span className="font-bold text-amber-400">₦{ord.totalAmount}</span>
                </p>
                <p className="text-xs text-neutral-500">Received at {ord.createdAt}</p>
              </div>
            </div>

            {ord.status !== "OUT_FOR_DELIVERY" && ord.status !== "DELIVERED" && (
              <button
                type="button"
                onClick={() => advanceOrderStatus(ord.id)}
                className="mt-5 w-full py-2.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-white font-bold text-xs uppercase tracking-wider transition-colors border border-neutral-700"
              >
                Advance Status →{" "}
                {ord.status === "CONFIRMED"
                  ? "Mark Preparing"
                  : ord.status === "PREPARING"
                  ? "Mark Ready"
                  : "Dispatch"}
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};
