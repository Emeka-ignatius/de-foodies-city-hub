"use client";

import React, { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { adminSetOrderStatusAction, assignDeliveryAction, bookCourierAction, cancelOrderAction, locateOrderAddressAction, quoteOrderDeliveryAction, refreshCourierAction, releaseCourierAction, retryRefundAction } from "@/actions/admin-orders";
import { unwrap, type ActionResult } from "@/lib/action-result";
import { orderUpdateMessage, reviewRequestMessage, stillWantItMessage, waLink } from "@/lib/whatsapp";
import { prepWindowText } from "@/lib/prep-time";

/** Google Business Profile "ask for reviews" link (Business Profile → Read reviews → Get more reviews) */
const REVIEW_URL = process.env.NEXT_PUBLIC_GOOGLE_REVIEW_URL || "";
import type { AdminOrderRow, OrderDeliveryQuote } from "@/lib/admin-orders-service";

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

/** Too-old unpaid orders aren't worth chasing: the "still want it?" button only shows for ones under 3 days old. */
const CHASE_WINDOW_MS = 3 * 24 * 60 * 60 * 1000;

const ghost = "px-3 py-1.5 rounded-lg bg-neutral-800 text-neutral-200 text-xs font-bold hover:bg-neutral-700 disabled:opacity-50";

type Agent = { id: string; name: string };

/** "Saturday at 10:00 am" in Lagos time, for scheduled orders. */
const lagosWhen = (iso: string) =>
  new Date(iso).toLocaleString("en-NG", { weekday: "long", hour: "numeric", minute: "2-digit", timeZone: "Africa/Lagos" }).replace(/^(\w+),? /, "$1 at ");

const UPDATE_LABEL: Record<string, string> = {
  CONFIRMED: "Confirm the order on WhatsApp",
  PREPARING: "Say it's being prepared on WhatsApp",
  READY: "Say it's ready on WhatsApp",
  OUT_FOR_DELIVERY: "Say it's on the way on WhatsApp",
};

/** Opens WhatsApp with a message for the order's current step, written and ready: the admin just taps Send. */
function WhatsAppUpdate({ o }: { o: AdminOrderRow }) {
  const text = orderUpdateMessage({
    name: o.customerName,
    orderNumber: o.orderNumber,
    status: o.status,
    fulfillmentType: o.fulfillmentType,
    total: o.paidTotal,
    items: o.items.map((i) => ({ quantity: i.quantity, name: i.name })),
    trackUrl: o.trackUrl,
    rider: o.status === "OUT_FOR_DELIVERY" ? { name: o.riderName, phone: o.riderPhone } : null,
    branchName: o.branchName,
    // eslint-disable-next-line react-hooks/purity -- the time left only needs to be right when the button is drawn
    readyText: prepWindowText((Date.now() - Math.max(new Date(o.paidAt ?? o.createdAt).getTime(), o.scheduledFor ? Date.parse(o.scheduledFor) : 0)) / 60000),
    scheduledText: o.scheduledFor ? lagosWhen(o.scheduledFor) : null,
    referral: o.referral ?? null,
  });
  if (!text || !o.customerPhone || !UPDATE_LABEL[o.status]) return null;
  return (
    <a
      href={waLink(o.customerPhone, text)}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center px-3 py-2 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs font-extrabold hover:bg-emerald-500/20">
      {UPDATE_LABEL[o.status]}
    </a>
  );
}

/** A small in-page confirmation window (instead of the browser's pop-up, which is easy to tap through). */
const ConfirmModal: React.FC<{
  title: string;
  children: React.ReactNode;
  confirmLabel: string;
  confirmDisabled?: boolean;
  danger?: boolean;
  busy: boolean;
  onConfirm: () => void;
  onClose: () => void;
}> = ({ title, children, confirmLabel, confirmDisabled, danger, busy, onConfirm, onClose }) => {
  const cancelRef = useRef<HTMLButtonElement>(null);
  const close = useRef(onClose);
  useEffect(() => {
    close.current = busy ? () => {} : onClose; // don't let Escape / a stray tap close it mid-booking
  });
  useEffect(() => {
    cancelRef.current?.focus(); // once, on open
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close.current();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 p-4" onClick={() => close.current()}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        className="w-full max-w-md rounded-2xl border border-neutral-700 bg-neutral-900 p-5 text-sm text-neutral-300 shadow-2xl"
        onClick={(e) => e.stopPropagation()}>
        <h2 id="confirm-title" className="text-base font-black text-white">
          {title}
        </h2>
        <div className="mt-3 space-y-3">{children}</div>
        <div className="mt-5 flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
          <button ref={cancelRef} type="button" onClick={onClose} disabled={busy} className="px-4 py-2.5 rounded-lg bg-neutral-800 text-neutral-200 text-sm font-bold hover:bg-neutral-700 disabled:opacity-50">
            Go back
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy || confirmDisabled}
            className={`px-4 py-2.5 rounded-lg text-sm font-extrabold disabled:opacity-50 ${danger ? "bg-red-500 text-white" : "bg-[#F29F05] text-[#2A0505]"}`}>
            {busy ? "Working…" : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};

/** "you cover ₦1,200" / "₦300 left over" / "same as the customer paid" */
function margin(paid: number | null, cost: number | null): { text: string; tone: string } | null {
  if (cost == null) return null;
  const p = paid ?? 1500;
  if (cost > p) return { text: `you cover ${naira(cost - p)}`, tone: "text-red-300" };
  if (cost < p) return { text: `${naira(p - cost)} left over`, tone: "text-emerald-300" };
  return { text: "same as the customer paid", tone: "text-neutral-400" };
}

/** The money side of a delivery: what the customer paid against what each courier costs right now. */
const PriceTable: React.FC<{ q: OrderDeliveryQuote; picked: string | null }> = ({ q, picked }) => {
  const rows: { label: string; cost: number | null; missing: string; on: boolean }[] = [
    { label: "Chowdeck ride now", cost: q.chowdeck, missing: "no price from Chowdeck", on: picked === "chowdeck" },
    { label: "Our rider", cost: q.own, missing: "too far for our rider", on: picked === "own" },
  ];
  return (
    <div className="rounded-lg bg-neutral-950/60 p-3 space-y-1.5">
      {q.label && <p className="text-neutral-300">📍 {q.label}</p>}
      <p className="flex justify-between gap-3">
        <span>Customer paid for delivery</span>
        <span className="font-bold text-white tabular-nums">{q.paid != null ? naira(q.paid) : `${naira(1500)} (standard)`}</span>
      </p>
      {rows.map((r) => {
        const m = margin(q.paid, r.cost);
        return (
          <p key={r.label} className="flex justify-between gap-3">
            <span>
              {r.label}
              {r.on && <span className="ml-1 text-[10px] font-bold uppercase text-[#F29F05]">customer&apos;s pick</span>}
            </span>
            <span className="text-right tabular-nums">
              {r.cost != null ? <span className="font-bold text-white">{naira(r.cost)}</span> : <span className="text-neutral-500">{r.missing}</span>}
              {m && <span className={`block text-[11px] ${m.tone}`}>{m.text}</span>}
            </span>
          </p>
        );
      })}
      <p className="text-[11px] text-neutral-500">
        {q.km != null ? `About ${Math.max(1, Math.round(q.km))} km by road · ` : ""}priced {new Date(q.checkedAt).toLocaleTimeString("en-NG", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Lagos" })}
      </p>
    </div>
  );
};

const OrderRow: React.FC<{ o: AdminOrderRow; agents: Agent[]; run: <T>(call: () => Promise<ActionResult<T>>, ok: (r: T) => string) => Promise<boolean>; busy: boolean }> = ({ o, agents, run, busy }) => {
  const [open, setOpen] = useState(false);
  const [openedAt] = useState(() => Date.now());
  const paid = o.paymentStatus === "PAID" || o.paymentStatus === "REFUNDED";
  const final = o.status === "DELIVERED" || o.status === "CANCELLED";
  const [quote, setQuote] = useState<OrderDeliveryQuote | null>(null);
  const [quoting, setQuoting] = useState(false);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<"book" | "release" | null>(null);
  const canSend = o.fulfillmentType === "DELIVERY" && paid && !final;

  /** Asks Chowdeck for today's price (free) and works out our rider's band. */
  const loadQuote = async () => {
    setQuoting(true);
    setQuoteError(null);
    const r = await quoteOrderDeliveryAction(o.id).catch(() => null);
    setQuoting(false);
    if (r?.ok) setQuote((prev) => ({ ...r.data, label: r.data.label ?? prev?.label ?? null }));
    else setQuoteError(r && !r.ok ? r.error : "Couldn't get prices. Try again.");
  };

  const toggle = () => {
    const next = !open;
    setOpen(next);
    // Opening a located, unsent delivery shows the ride prices straight away.
    if (next && canSend && o.onMap && !o.courierReference && !quote && !quoting) loadQuote();
  };

  const openBook = () => {
    setConfirm("book");
    // Prices move; anything older than 2 minutes is asked for again so the window shows what you'll be charged.
    if (!quote || Date.now() - new Date(quote.checkedAt).getTime() > 2 * 60 * 1000) loadQuote();
  };
  // The steps an admin can move a PAID order to (cancelling has its own button so refunds always happen)
  const steps = ["CONFIRMED", "PREPARING", "READY", ...(o.fulfillmentType === "DELIVERY" ? ["OUT_FOR_DELIVERY"] : []), "DELIVERED"];

  return (
    <li className="py-4">
      <button type="button" onClick={toggle} className="w-full flex flex-wrap items-center gap-x-4 gap-y-2 text-left" aria-expanded={open}>
        <span className="font-black text-white tabular-nums">#{o.orderNumber}</span>
        <span className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${STATUS_TONE[o.status] ?? ""}`}>{STATUS_LABEL[o.status] ?? o.status}</span>
        {o.runningLong && <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-red-500/20 text-red-300">RUNNING LONG</span>}
        {o.needsRefund && <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-[#CCC460]/20 text-[#CCC460]">NEEDS REFUND</span>}
        {o.paymentStatus === "REFUNDED" && <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-neutral-700 text-neutral-300">REFUNDED</span>}
        <span className="text-xs text-neutral-400">
          {TYPE_LABEL[o.fulfillmentType]}
          {o.tableNumber ? ` · ${o.tableNumber}` : ""}
          {` · ${o.branchName}`}
        </span>
        {o.scheduledFor && !final && (
          <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-violet-500/20 text-violet-200">COOK {lagosWhen(o.scheduledFor).toUpperCase()}</span>
        )}
        <span className="text-xs text-neutral-400 truncate">{o.customerName}</span>
        {o.isGuest && <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-neutral-700 text-neutral-300">GUEST</span>}
        {o.fulfillmentType === "DELIVERY" && !final && (
          <span className="text-xs text-neutral-500">
            🛵{" "}
            {o.courierReference
              ? `Chowdeck · ${(o.courierStatus ?? "booked").replace(/_/g, " ")}`
              : o.deliveryCourier === "own"
                ? `Our rider · ${o.assignedAgentName ?? "not assigned"}`
                : (o.assignedAgentName ?? (o.deliveryCourier === "chowdeck" ? "Chowdeck · not booked" : "No rider yet"))}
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
            <p className="mt-2 text-xs text-neutral-500">
              {o.isGuest ? "Ordered as a guest (no account). " : ""}
              {o.marketingConsent ? (
                <span className="font-bold text-emerald-300" data-testid="marketing-consent">
                  ✓ OK to send deals by WhatsApp or email
                </span>
              ) : (
                <span data-testid="marketing-consent">No marketing consent: don&apos;t send deals</span>
              )}
            </p>

            {o.source && <p className="mt-1 text-xs text-neutral-500">Came from: <span className="text-neutral-300">{o.source}</span></p>}
            {o.discount > 0 && (
              <p className="mt-1 text-xs text-neutral-500">
                Used code <span className="font-bold text-[#F29F05]">{o.promoCode}</span>: {naira(o.discount)} off the food
              </p>
            )}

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
                  <span className="font-bold text-neutral-200">
                    {o.deliveryCourier === "own" ? "Customer chose our rider" : o.deliveryCourier === "chowdeck" ? "Customer chose Chowdeck" : "Delivery"}
                  </span>
                  {o.deliveryFee != null ? ` · paid ${naira(o.deliveryFee)} for delivery` : " · paid the standard fee"}
                  {o.courierReference ? ` · Chowdeck ${o.courierReference} · ${(o.courierStatus ?? "booked").replace(/_/g, " ")}` : ""}
                  {!o.courierReference && o.courierStatus === "cancelled" ? " · last Chowdeck ride was cancelled" : ""}
                </p>
                {o.deliveryCourier === "own" && !o.courierReference && (
                  <p className="text-neutral-500">Assign one of your riders above. You can still send it with Chowdeck if your riders are busy.</p>
                )}
                {!o.courierReference && quote && <PriceTable q={quote} picked={o.deliveryCourier} />}
                {!o.courierReference && quoting && !quote && <p className="text-neutral-500">Getting ride prices…</p>}
                {!o.courierReference && quoteError && <p className="text-red-400">{quoteError}</p>}
                <div className="flex flex-wrap gap-2">
                  {!o.courierReference && !o.onMap && (
                    <button
                      type="button"
                      disabled={busy}
                      className={ghost}
                      onClick={() =>
                        run(
                          () => locateOrderAddressAction(o.id),
                          (r) => {
                            setQuote(r.quote);
                            return `Found: ${r.label}${r.others ? ` (${r.others} other match${r.others > 1 ? "es" : ""}; check it's right)` : ""}`;
                          }
                        )
                      }>
                      Find address on map
                    </button>
                  )}
                  {!o.courierReference && o.onMap && (
                    <button type="button" disabled={busy} className="px-3 py-1.5 rounded-lg bg-[#F29F05] text-[#2A0505] text-xs font-extrabold disabled:opacity-50" onClick={openBook}>
                      {o.deliveryCourier === "own" ? "Send with Chowdeck instead…" : "Book Chowdeck rider…"}
                    </button>
                  )}
                  {!o.courierReference && o.onMap && (
                    <button type="button" disabled={quoting} className={ghost} onClick={loadQuote}>
                      {quoting ? "Checking…" : quote ? "Refresh prices" : "Check ride prices"}
                    </button>
                  )}
                  {o.courierReference && (
                    <button type="button" disabled={busy} className={ghost} onClick={() => run(() => refreshCourierAction(o.id), (r) => r.message)}>
                      Check rider status
                    </button>
                  )}
                  {o.courierReference && (
                    <button type="button" disabled={busy} className={ghost} onClick={() => setConfirm("release")}>
                      Ride cancelled with Chowdeck…
                    </button>
                  )}
                </div>
              </div>
            )}
            {confirm === "book" && (
              <ConfirmModal
                title={`Book a Chowdeck rider for #${o.orderNumber}?`}
                confirmLabel={quote?.chowdeck != null ? `Yes, book for ${naira(quote.chowdeck)}` : "Yes, book the rider"}
                confirmDisabled={quoting}
                busy={busy}
                onClose={() => setConfirm(null)}
                onConfirm={async () => {
                  const ok = await run(() => bookCourierAction(o.id), (r) => r.message);
                  if (ok) setConfirm(null);
                }}>
                <p>
                  A rider will be sent to the kitchen straight away to collect for <span className="font-bold text-white">{o.customerName}</span>
                  {o.address ? (
                    <>
                      {" "}
                      at <span className="text-white">{o.address}</span>
                    </>
                  ) : null}
                  .
                </p>
                {quoting && <p className="text-neutral-500">Getting today&apos;s Chowdeck price…</p>}
                {quote && <PriceTable q={quote} picked={o.deliveryCourier} />}
                {!quoting && quote && quote.chowdeck == null && (
                  <p className="text-[#F29F05]">Chowdeck didn&apos;t give a price just now, so the booking may fail. You can still try.</p>
                )}
                <p className="rounded-lg border border-[#F29F05]/30 bg-[#F29F05]/10 p-3 text-xs text-[#F29F05]">
                  Only book when the food is nearly ready. Once booked, cancelling means contacting Chowdeck support: we can&apos;t cancel it from here.
                </p>
              </ConfirmModal>
            )}
            {confirm === "release" && (
              <ConfirmModal
                title="Has Chowdeck cancelled this ride?"
                confirmLabel="Yes, it's cancelled. Clear it"
                danger
                busy={busy}
                onClose={() => setConfirm(null)}
                onConfirm={async () => {
                  const ok = await run(() => releaseCourierAction(o.id), (r) => r.message);
                  if (ok) setConfirm(null);
                }}>
                <p>
                  Only do this <span className="font-bold text-white">after Chowdeck support has confirmed</span> that ride{" "}
                  <span className="font-mono text-white">{o.courierReference}</span> is cancelled. This button doesn&apos;t cancel anything at Chowdeck.
                </p>
                <p>It clears the booking here, so you can send the order with your own rider or book Chowdeck again.</p>
              </ConfirmModal>
            )}
            {!paid && !final && <p className="text-xs text-neutral-500">Not paid yet. It moves on its own once payment is confirmed, or you can cancel it.</p>}

            {paid && !final && o.customerPhone && <WhatsAppUpdate o={o} />}
            {!paid && o.status === "AWAITING_PAYMENT" && o.paymentStatus === "PENDING" && o.customerPhone && openedAt - Date.parse(o.createdAt) < CHASE_WINDOW_MS && (
              <a
                href={waLink(o.customerPhone, stillWantItMessage({ name: o.customerName, items: o.items.map((i) => ({ quantity: i.quantity, name: i.name })), total: o.paidTotal }))}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center px-3 py-2 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs font-extrabold hover:bg-emerald-500/20">
                Still want it? on WhatsApp
              </a>
            )}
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
