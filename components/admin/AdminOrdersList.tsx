"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { adminSetOrderStatusAction, assignDeliveryAction, bookCourierAction, cancelOrderAction, locateOrderAddressAction, refreshCourierAction, retryRefundAction } from "@/actions/admin-orders";
import { unwrap, type ActionResult } from "@/lib/action-result";
import { reviewRequestMessage, waLink } from "@/lib/whatsapp";

/** Google Business Profile "ask for reviews" link (Business Profile → Read reviews → Get more reviews) */
const REVIEW_URL = process.env.NEXT_PUBLIC_GOOGLE_REVIEW_URL || "";
import type { AdminOrderRow } from "@/lib/admin-orders-service";

const naira = (n: number) => `₦${n.toLocaleString("en-NG", { maximumFractionDigits: 2 })}`;
const when = (iso: string) => new Date(iso).toLocaleString("en-NG", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Lagos" });

const STATUS_LABEL: Record<string, string> = {
  AWAITING_PAYMENT: "Awaiting payment",
  CONFIRMED: "Confirmed",
  PREPARING: "Preparing",
  READY: "Ready",
  OUT_FOR_DELIVERY: "Out for delivery",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
};
const TYPE_LABEL: Record<string, string> = { DELIVERY: "Delivery", PICKUP: "Pickup", DINE_IN: "Dine-in" };
const STATUS_TONE: Record<string, string> = {
  AWAITING_PAYMENT: "bg-neutral-700 text-neutral-200",
  CONFIRMED: "bg-sky-500/15 text-sky-300",
  PREPARING: "bg-amber-500/15 text-amber-300",
  READY: "bg-[#F29F05]/20 text-[#F29F05]",
  OUT_FOR_DELIVERY: "bg-indigo-500/15 text-indigo-300",
  DELIVERED: "bg-emerald-500/15 text-emerald-300",
  CANCELLED: "bg-red-500/15 text-red-300",
};

const ghost = "px-3 py-1.5 rounded-lg bg-neutral-800 text-neutral-200 text-xs font-bold hover:bg-neutral-700 disabled:opacity-50";

type Agent = { id: string; name: string };

const OrderRow: React.FC<{ o: AdminOrderRow; agents: Agent[]; run: <T>(call: () => Promise<ActionResult<T>>, ok: (r: T) => string) => Promise<boolean>; busy: boolean }> = ({ o, agents, run, busy }) => {
  const [open, setOpen] = useState(false);
  const paid = o.paymentStatus === "PAID" || o.paymentStatus === "REFUNDED";
  const final = o.status === "DELIVERED" || o.status === "CANCELLED";
  // The steps an admin can move a PAID order to (cancelling has its own button so refunds always happen)
  const steps = ["CONFIRMED", "PREPARING", "READY", ...(o.fulfillmentType === "DELIVERY" ? ["OUT_FOR_DELIVERY"] : []), "DELIVERED"];

  return (
    <li className="py-4">
      <button type="button" onClick={() => setOpen((v) => !v)} className="w-full flex flex-wrap items-center gap-x-4 gap-y-2 text-left" aria-expanded={open}>
        <span className="font-black text-white tabular-nums">#{o.orderNumber}</span>
        <span className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${STATUS_TONE[o.status] ?? ""}`}>{STATUS_LABEL[o.status] ?? o.status}</span>
        {o.runningLong && <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-red-500/20 text-red-300">RUNNING LONG</span>}
        {o.needsRefund && <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-[#CCC460]/20 text-[#CCC460]">NEEDS REFUND</span>}
        {o.paymentStatus === "REFUNDED" && <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-neutral-700 text-neutral-300">REFUNDED</span>}
        <span className="text-xs text-neutral-400">
          {TYPE_LABEL[o.fulfillmentType]}
          {o.tableNumber ? ` · ${o.tableNumber}` : ""}
        </span>
        <span className="text-xs text-neutral-400 truncate">{o.customerName}</span>
        {o.fulfillmentType === "DELIVERY" && !final && (
          <span className="text-xs text-neutral-500">
            🛵 {o.courierReference ? `Chowdeck · ${(o.courierStatus ?? "booked").replace(/_/g, " ")}` : (o.assignedAgentName ?? "No rider yet")}
          </span>
        )}
        <span className="ml-auto flex items-center gap-4">
          <span className="text-xs text-neutral-500">{when(o.createdAt)}</span>
          <span className="font-bold text-white tabular-nums">{naira(o.totalAmount)}</span>
        </span>
      </button>

      {open && (
        <div className="mt-4 grid lg:grid-cols-3 gap-6 text-sm">
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-500 mb-2">Customer</h3>
            <p className="text-white">{o.customerName}</p>
            {o.customerPhone && <p className="text-neutral-400">{o.customerPhone}</p>}
            {o.customerEmail && <p className="text-neutral-400 break-all">{o.customerEmail}</p>}
            {o.address && <p className="mt-2 text-neutral-300">{o.address}</p>}

            <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-500 mt-5 mb-2">Items</h3>
            <ul className="space-y-1">
              {o.items.map((i, n) => (
                <li key={n} className="text-neutral-300">
                  {i.quantity} × {i.name}
                  {i.modifiers.length > 0 && <span className="text-neutral-500"> ({i.modifiers.join(", ")})</span>}
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-500 mb-2">History</h3>
            <ol className="space-y-1.5">
              {o.history.map((h, n) => (
                <li key={n} className="text-xs text-neutral-400">
                  <span className="text-neutral-200 font-semibold">{STATUS_LABEL[h.status] ?? h.status}</span> · {when(h.at)}
                  {h.by && ` · ${h.by}`}
                  {h.note && <span className="block text-neutral-500">{h.note}</span>}
                </li>
              ))}
              {o.history.length === 0 && <li className="text-xs text-neutral-500">No changes yet.</li>}
            </ol>
          </div>

          <div className="space-y-4">
            {paid && !final && (
              <label className="block text-xs text-neutral-400">
                Move to
                <select
                  className="mt-1 block h-10 w-full px-3 rounded-lg bg-neutral-950 border border-neutral-700 text-white text-sm"
                  value=""
                  disabled={busy}
                  onChange={(e) => e.target.value && run(() => adminSetOrderStatusAction(o.id, e.target.value), () => "Order updated")}
                >
                  <option value="">Choose a step…</option>
                  {steps.filter((s) => s !== o.status).map((s) => (
                    <option key={s} value={s}>
                      {STATUS_LABEL[s]}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {o.fulfillmentType === "DELIVERY" && !final && (
              <label className="block text-xs text-neutral-400">
                Rider
                <select
                  className="mt-1 block h-10 w-full px-3 rounded-lg bg-neutral-950 border border-neutral-700 text-white text-sm"
                  value={o.assignedAgentId ?? ""}
                  disabled={busy}
                  onChange={(e) => run(() => assignDeliveryAction(o.id, e.target.value || null), () => (e.target.value ? "Rider assigned" : "Rider removed"))}
                >
                  <option value="">Anyone can take it</option>
                  {agents.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {o.fulfillmentType === "DELIVERY" && paid && !final && (
              <div className="sm:col-span-2 rounded-lg border border-neutral-800 p-3 text-xs text-neutral-400 space-y-2">
                <p>
                  <span className="font-bold text-neutral-200">Chowdeck</span>
                  {o.deliveryFee != null ? ` · customer paid ${naira(o.deliveryFee)} for delivery` : " · customer paid the standard fee"}
                  {o.courierReference ? ` · ${o.courierReference} · ${(o.courierStatus ?? "booked").replace(/_/g, " ")}` : ""}
                </p>
                <div className="flex flex-wrap gap-2">
                  {!o.courierReference && !o.onMap && (
                    <button type="button" disabled={busy} className={ghost} onClick={() => run(() => locateOrderAddressAction(o.id), (r) => `Found: ${r.label}${r.others ? ` (${r.others} other match${r.others > 1 ? "es" : ""}; check it's right)` : ""}`)}>
                      Find address on map
                    </button>
                  )}
                  {!o.courierReference && o.onMap && (
                    <button
                      type="button"
                      disabled={busy}
                      className="px-3 py-1.5 rounded-lg bg-[#F29F05] text-[#2A0505] text-xs font-extrabold disabled:opacity-50"
                      onClick={() => {
                        if (!window.confirm("Book a Chowdeck rider for this order now? Only do this when the food is nearly ready.")) return;
                        run(() => bookCourierAction(o.id), (r) => r.message);
                      }}>
                      Book Chowdeck rider
                    </button>
                  )}
                  {o.courierReference && (
                    <button type="button" disabled={busy} className={ghost} onClick={() => run(() => refreshCourierAction(o.id), (r) => r.message)}>
                      Check rider status
                    </button>
                  )}
                </div>
              </div>
            )}
            {!paid && !final && <p className="text-xs text-neutral-500">Not paid yet. It moves on its own once payment is confirmed, or you can cancel it.</p>}

            {o.status === "DELIVERED" && o.customerPhone && (
              <a
                href={waLink(o.customerPhone, reviewRequestMessage({ name: o.customerName, reviewUrl: REVIEW_URL }))}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center px-3 py-2 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs font-extrabold hover:bg-emerald-500/20">
                {REVIEW_URL ? "Ask for a Google review" : "Ask how it was"} on WhatsApp
              </a>
            )}
            {o.status !== "CANCELLED" && o.status !== "DELIVERED" && (
              <button
                type="button"
                disabled={busy}
                className="px-3 py-2 rounded-lg bg-red-500/10 border border-red-500/30 text-red-300 text-xs font-extrabold hover:bg-red-500/20 disabled:opacity-50"
                onClick={() => {
                  const reason = window.prompt(paid ? "Why are you cancelling? The customer will be refunded and emailed." : "Why are you cancelling this order?");
                  if (reason === null) return;
                  run(() => cancelOrderAction(o.id, reason), (r) => r.message);
                }}
              >
                {paid ? "Cancel & refund" : "Cancel order"}
              </button>
            )}

            {o.needsRefund && (
              <button type="button" disabled={busy} className={ghost} onClick={() => run(() => retryRefundAction(o.id), (r) => r.message)}>
                Retry refund
              </button>
            )}
          </div>
        </div>
      )}
    </li>
  );
};

export const AdminOrdersList: React.FC<{ rows: AdminOrderRow[]; agents: Agent[] }> = ({ rows, agents }) => {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const run = async <T,>(call: () => Promise<ActionResult<T>>, ok: (r: T) => string) => {
    setBusy(true);
    setMsg(null);
    try {
      const r = unwrap(await call());
      setMsg({ ok: true, text: ok(r) });
      router.refresh();
      return true;
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : "Something went wrong" });
      return false;
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      {msg && <p className={`mb-3 text-sm font-semibold ${msg.ok ? "text-[#F29F05]" : "text-red-400"}`}>{msg.text}</p>}
      <ul className="divide-y divide-neutral-800">
        {rows.map((o) => (
          <OrderRow key={o.id} o={o} agents={agents} run={run} busy={busy} />
        ))}
        {rows.length === 0 && <li className="py-10 text-center text-sm text-neutral-500">No orders match.</li>}
      </ul>
    </div>
  );
};
