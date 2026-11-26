"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  advanceOrderStatusAction,
  claimDeliveryAction,
  getDeliveryQueueAction,
  reportDeliveryIssueAction,
} from "@/actions/kitchen";
import { unwrap } from "@/lib/action-result";

export interface DeliveryOrder {
  id: string;
  orderNumber: string;
  status: "READY" | "OUT_FOR_DELIVERY";
  address: string;
  customerName: string;
  phone: string | null;
  totalAmount: string;
  /** assigned to the person looking at the screen */
  mine: boolean;
  /** ready and nobody has taken it yet */
  claimable: boolean;
  assignedTo: string | null;
}

export const DeliveryConsole: React.FC<{ initialOrders: DeliveryOrder[] }> = ({ initialOrders }) => {
  const [orders, setOrders] = useState(initialOrders);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [issueFor, setIssueFor] = useState<string | null>(null);
  const [issueText, setIssueText] = useState("");

  const refresh = useCallback(async () => {
    try {
      setOrders(await getDeliveryQueueAction());
    } catch {
      // keep the last known list
    }
  }, []);

  // Any order event may add/remove a delivery: refetch the (small) queue.
  useEffect(() => {
    const es = new EventSource("/api/kitchen/stream");
    es.onmessage = (e) => {
      try {
        if (JSON.parse(e.data)?.orderNumber) refresh();
      } catch {
        // "connected" frame
      }
    };
    const poll = setInterval(refresh, 30000); // safety net if SSE drops
    return () => {
      es.close();
      clearInterval(poll);
    };
  }, [refresh]);

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2500);
  };

  const advance = async (o: DeliveryOrder) => {
    setBusyId(o.id);
    setError(null);
    try {
      const to = o.status === "READY" ? "OUT_FOR_DELIVERY" : "DELIVERED";
      unwrap(await advanceOrderStatusAction(o.id, to));
      if (to === "DELIVERED") flash(`✓ #${o.orderNumber} delivered`);
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update order");
    } finally {
      setBusyId(null);
    }
  };

  const claim = async (o: DeliveryOrder) => {
    setBusyId(o.id);
    setError(null);
    try {
      unwrap(await claimDeliveryAction(o.id));
      flash(`#${o.orderNumber} is yours`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not take this delivery");
    } finally {
      await refresh();
      setBusyId(null);
    }
  };

  const submitIssue = async (o: DeliveryOrder) => {
    try {
      unwrap(await reportDeliveryIssueAction(o.id, issueText));
      setIssueFor(null);
      setIssueText("");
      flash("Issue sent to admin");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not report issue");
    }
  };

  return (
    <div className="space-y-4">
      {toast && (
        <div className="fixed top-16 inset-x-4 z-50 mx-auto max-w-md rounded-2xl bg-[#F29F05] text-[#2A0505] font-extrabold text-center py-3">
          {toast}
        </div>
      )}
      {error && <p className="text-red-400 font-semibold">{error}</p>}

      {orders.length === 0 && (
        <div className="text-center py-20 text-[#7A767B] text-xl font-semibold">
          No deliveries waiting right now
        </div>
      )}

      {orders.map((o) => (
        <article key={o.id} className="rounded-3xl bg-white/5 border border-white/10 p-5 space-y-4">
          <div className="flex items-center justify-between text-sm text-[#7A767B] font-bold">
            <span>🛵 Delivery · #{o.orderNumber}</span>
            <span className="text-white">₦{Number(o.totalAmount).toLocaleString()}</span>
          </div>

          <p className="text-2xl font-extrabold leading-snug">{o.address || "No address provided"}</p>

          <div className="flex items-center justify-between">
            <div>
              <p className="text-lg font-bold">{o.customerName}</p>
              {o.phone && <p className="text-base text-[#7A767B]">{o.phone}</p>}
            </div>
            <div className="flex gap-2">
              {o.phone && (
                <a
                  href={`tel:${o.phone}`}
                  aria-label={`Call ${o.customerName}`}
                  className="h-14 w-14 rounded-2xl bg-white/10 flex items-center justify-center text-2xl"
                >
                  📞
                </a>
              )}
              {o.address && (
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(o.address)}`}
                  target="_blank"
                  rel="noreferrer"
                  aria-label="Directions"
                  className="h-14 w-14 rounded-2xl bg-white/10 flex items-center justify-center text-2xl"
                >
                  🧭
                </a>
              )}
            </div>
          </div>

          {o.claimable ? (
            <button
              type="button"
              disabled={busyId === o.id}
              onClick={() => claim(o)}
              className="w-full h-16 rounded-2xl bg-[#F29F05] text-[#2A0505] text-xl font-extrabold disabled:opacity-50"
            >
              Take this delivery
            </button>
          ) : o.mine ? (
            <button
              type="button"
              disabled={busyId === o.id}
              onClick={() => advance(o)}
              className="w-full h-16 rounded-2xl bg-[#F29F05] text-[#2A0505] text-xl font-extrabold disabled:opacity-50"
            >
              {o.status === "READY" ? "Mark Out for Delivery" : "Mark Delivered"}
            </button>
          ) : (
            <p className="text-center text-sm font-bold text-[#7A767B]">With {o.assignedTo ?? "another rider"}</p>
          )}

          {issueFor === o.id ? (
            <div className="space-y-2">
              <textarea
                value={issueText}
                onChange={(e) => setIssueText(e.target.value)}
                placeholder="e.g. Customer not picking up, address unclear"
                className="w-full rounded-2xl bg-black/40 border border-white/10 p-3 text-base"
                rows={3}
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => submitIssue(o)}
                  className="flex-1 h-12 rounded-xl bg-white/10 font-bold"
                >
                  Send to Admin
                </button>
                <button
                  type="button"
                  onClick={() => setIssueFor(null)}
                  className="h-12 px-4 rounded-xl text-[#7A767B] font-bold"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setIssueFor(o.id)}
              className="w-full text-center text-sm font-bold text-[#7A767B] underline py-1"
            >
              Report an Issue
            </button>
          )}
        </article>
      ))}
    </div>
  );
};
