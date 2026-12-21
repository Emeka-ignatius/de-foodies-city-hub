"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import type { FulfillmentStatus } from "@prisma/client";
import { advanceOrderStatusAction, getKitchenQueueAction } from "@/actions/kitchen";
import { unwrap } from "@/lib/action-result";
import { kitchenClock, mmss, KITCHEN_WARN_MINUTES, START_WITHIN_MINUTES, type KitchenClock } from "@/lib/kitchen-timer";
import { PREP_MAX_MINUTES } from "@/lib/prep-time";

export interface KitchenOrderFeedItem {
  id: string;
  orderNumber: string;
  status: "AWAITING_PAYMENT" | "CONFIRMED" | "PREPARING" | "READY" | "OUT_FOR_DELIVERY" | "DELIVERED" | "CANCELLED";
  totalAmount: string;
  createdAt: string;
  itemsCount: number;
  fulfillmentType?: "DELIVERY" | "PICKUP" | "DINE_IN";
  tableNumber?: string | null;
  items?: { quantity: number; name: string; extras: string[] }[];
  paidAt?: string;
  preparingAt?: string | null;
  /** The customer asked for it to be cooked later: it waits under "Coming up" until then */
  scheduledFor?: string | null;
  branchName?: string;
}

/** Paid, not started, and booked for later than now. */
const isUpcoming = (o: KitchenOrderFeedItem, now: number) => o.status === "CONFIRMED" && !!o.scheduledFor && Date.parse(o.scheduledFor) > now;
const startsAt = (iso: string) => new Date(iso).toLocaleString("en-NG", { weekday: "short", hour: "numeric", minute: "2-digit", timeZone: "Africa/Lagos" });

/** The one step this screen can take for an order, if any. Delivery orders hand over to the delivery agent at READY. */
function nextStep(o: KitchenOrderFeedItem): { to: KitchenOrderFeedItem["status"]; label: string } | null {
  if (o.status === "CONFIRMED") return { to: "PREPARING", label: "Start cooking →" };
  if (o.status === "PREPARING") return { to: "READY", label: "Mark Ready →" };
  if (o.status === "READY" && o.fulfillmentType === "DINE_IN") return { to: "DELIVERED", label: "Mark Served ✓" };
  if (o.status === "READY" && o.fulfillmentType === "PICKUP") return { to: "DELIVERED", label: "Mark Collected ✓" };
  return null;
}

const WHERE: Record<string, string> = { DELIVERY: "Delivery", PICKUP: "Pickup", DINE_IN: "Dine-in" };
const VISIBLE = new Set(["CONFIRMED", "PREPARING", "READY", "OUT_FOR_DELIVERY"]);
const SOUND_KEY = "dfch-kitchen-sound";

const CLOCK_STYLE: Record<KitchenClock, { card: string; badge: string }> = {
  waiting: { card: "border-[#F29F05]/60", badge: "bg-[#F29F05] text-[#2A0505]" },
  "start-now": { card: "border-[#F29F05] ring-2 ring-[#F29F05]/40", badge: "bg-[#F29F05] text-[#2A0505]" },
  cooking: { card: "border-sky-500/40", badge: "bg-sky-500/20 text-sky-300" },
  soon: { card: "border-amber-400 ring-2 ring-amber-400/40", badge: "bg-amber-400 text-neutral-900" },
  late: { card: "border-red-500 ring-2 ring-red-500/50", badge: "bg-red-500 text-white" },
  done: { card: "border-emerald-500/30", badge: "bg-emerald-500/20 text-emerald-300" },
};

/** Short tones made in the browser (no sound files): two for a new order, three low ones for a deadline. */
function beep(ctx: AudioContext, kind: "new" | "warn") {
  const notes = kind === "new" ? [880, 1175] : [440, 440, 440];
  notes.forEach((hz, i) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const at = ctx.currentTime + i * 0.28;
    osc.frequency.value = hz;
    osc.type = kind === "new" ? "sine" : "square";
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(0.35, at + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.22);
    osc.connect(gain).connect(ctx.destination);
    osc.start(at);
    osc.stop(at + 0.25);
  });
}

const clockOf = (o: KitchenOrderFeedItem, now: number) => kitchenClock({ status: o.status, paidAt: o.paidAt ?? o.createdAt, preparingAt: o.preparingAt }, now);

export const KitchenLiveFeed: React.FC<{ initialOrders?: KitchenOrderFeedItem[] }> = ({ initialOrders = [] }) => {
  const [orders, setOrders] = useState<KitchenOrderFeedItem[]>(initialOrders);
  const [isConnected, setIsConnected] = useState<boolean>(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [soundOn, setSoundOn] = useState(false);
  const audio = useRef<AudioContext | null>(null);
  /** What each order's clock said last tick, so an alert sounds once per change and not every second */
  const lastClock = useRef(new Map<string, KitchenClock>(initialOrders.map((o) => [o.id, clockOf(o, now).clock])));

  // The live stream only works while the server is a single process. On serverless hosting the payment webhook
  // and this screen run on different instances, so events can be missed: re-read the queue every 10 seconds as well.
  const refresh = useCallback(async () => {
    try {
      setOrders((await getKitchenQueueAction()) as KitchenOrderFeedItem[]);
    } catch {
      // keep the last known list
    }
  }, []);

  useEffect(() => {
    const poll = setInterval(refresh, 10_000);
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      clearInterval(poll);
      clearInterval(tick);
    };
  }, [refresh]);

  useEffect(() => {
    const es = new EventSource("/api/kitchen/stream");
    es.onopen = () => setIsConnected(true);
    es.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        if (!data?.orderNumber) return;
        setOrders((prev) => {
          const before = prev.find((o) => o.id === data.orderId);
          const rest = prev.filter((o) => o.id !== data.orderId);
          if (!VISIBLE.has(data.status)) return rest;
          // The event is short: keep the dishes and times we already had until the next full read fills them in.
          const item: KitchenOrderFeedItem = {
            ...before,
            id: data.orderId,
            orderNumber: data.orderNumber,
            status: data.status,
            totalAmount: data.totalAmount,
            createdAt: data.createdAt,
            itemsCount: data.itemsCount,
            fulfillmentType: data.fulfillmentType,
            tableNumber: data.tableNumber,
          };
          return [...rest, item].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
        });
        if (data.type === "order.paid") void refresh(); // fetch the dishes straight away
      } catch {
        // connected / heartbeat frames
      }
    };
    es.onerror = () => setIsConnected(false);
    return () => es.close();
  }, [refresh]);

  // Sound: a new order, an order nobody has started, one with 10 minutes left, and one past its time.
  useEffect(() => {
    let alert: "new" | "warn" | null = null;
    const seen = lastClock.current;
    for (const o of orders) {
      if (isUpcoming(o, now)) continue; // rings as a new order when it's due
      const c = clockOf(o, now).clock;
      const was = seen.get(o.id);
      if (was === undefined && (c === "waiting" || c === "start-now")) alert = alert ?? "new";
      else if (was !== c && (c === "start-now" || c === "soon" || c === "late")) alert = "warn";
      seen.set(o.id, c);
    }
    for (const id of [...seen.keys()]) if (!orders.some((o) => o.id === id)) seen.delete(id);
    if (alert && soundOn && audio.current) beep(audio.current, alert);
  }, [orders, now, soundOn]);

  useEffect(() => {
    try {
      if (localStorage.getItem(SOUND_KEY) === "on") setSoundOn(true); // eslint-disable-line react-hooks/set-state-in-effect -- read once from this device
    } catch {
      /* private window */
    }
  }, []);
  // Browsers only allow sound after a tap on the page, so the first tap anywhere wakes the speaker up.
  useEffect(() => {
    if (!soundOn) return;
    const wake = () => {
      audio.current ??= new AudioContext();
      void audio.current.resume();
    };
    wake();
    window.addEventListener("pointerdown", wake);
    return () => window.removeEventListener("pointerdown", wake);
  }, [soundOn]);

  const toggleSound = () => {
    const on = !soundOn;
    setSoundOn(on);
    try {
      localStorage.setItem(SOUND_KEY, on ? "on" : "off");
    } catch {
      /* private window */
    }
    if (on) {
      audio.current ??= new AudioContext();
      void audio.current.resume().then(() => beep(audio.current!, "new"));
    }
  };

  const advanceOrderStatus = async (ord: KitchenOrderFeedItem) => {
    const step = nextStep(ord);
    if (!step) return;
    setBusyId(ord.id);
    setError(null);
    try {
      unwrap(await advanceOrderStatusAction(ord.id, step.to as FulfillmentStatus));
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update order");
    } finally {
      setBusyId(null);
    }
  };

  const active = orders.filter((o) => !isUpcoming(o, now));
  const upcoming = orders.filter((o) => isUpcoming(o, now));
  const late = active.filter((o) => clockOf(o, now).clock === "late").length;
  // Name the branch on each card only when this screen shows more than one (an admin watching every kitchen).
  const manyBranches = new Set(orders.map((o) => o.branchName).filter(Boolean)).size > 1;

  return (
    <div className="rounded-2xl border border-neutral-800 bg-neutral-900/40 p-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h3 className="text-xl font-extrabold text-white">🔥 Live Kitchen Queue</h3>
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold ${
              isConnected ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/30" : "bg-[#CCC460]/10 text-[#CCC460] border border-[#CCC460]/30"
            }`}
          >
            <span className={`h-2 w-2 rounded-full ${isConnected ? "bg-emerald-400 animate-pulse" : "bg-[#CCC460]"}`} />
            {isConnected ? "Live" : "Reconnecting…"}
          </span>
        </div>
        <div className="flex items-center gap-3">
          {late > 0 && <span className="rounded-full bg-red-500 px-3 py-1 text-xs font-extrabold text-white">{late} late</span>}
          <span className="text-xs text-neutral-400 font-semibold">In the queue: {active.length}</span>
          <button
            type="button"
            onClick={toggleSound}
            aria-pressed={soundOn}
            className={`h-9 rounded-lg px-3 text-xs font-extrabold ${soundOn ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40" : "bg-[#F29F05] text-[#2A0505]"}`}
          >
            {soundOn ? "🔔 Sound on" : "🔕 Turn on sound"}
          </button>
        </div>
      </div>

      <p className="mb-5 text-xs text-neutral-500">
        Every order is promised within {PREP_MAX_MINUTES} minutes of payment. Start within {START_WITHIN_MINUTES} minutes; cards turn amber with {KITCHEN_WARN_MINUTES} minutes left and red when late.
        {soundOn ? " Keep this tab open so the alarms can ring." : " Turn on sound to hear new orders and deadlines."}
      </p>

      {error && <p className="mb-4 text-sm text-red-400">{error}</p>}
      {active.length === 0 && <p className="text-sm text-neutral-500">No active orders. New paid orders appear here instantly.</p>}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {active.map((ord) => {
          const t = clockOf(ord, now);
          const style = CLOCK_STYLE[t.clock];
          const step = nextStep(ord);
          const due = new Date(t.dueAt).toLocaleTimeString("en-NG", { hour: "numeric", minute: "2-digit", timeZone: "Africa/Lagos" });
          return (
            <div key={ord.id} className={`rounded-xl border bg-neutral-900 p-5 flex flex-col justify-between ${style.card}`}>
              <div>
                <div className="flex items-start justify-between gap-2 mb-3">
                  <div>
                    <p className="font-extrabold text-white text-lg">#{ord.orderNumber.slice(-6)}</p>
                    {ord.fulfillmentType && (
                      <p className="text-xs font-bold text-neutral-400">
                        {WHERE[ord.fulfillmentType]}
                        {ord.fulfillmentType === "DINE_IN" && ord.tableNumber ? ` · ${ord.tableNumber}` : ""}
                        {manyBranches && ord.branchName ? ` · ${ord.branchName}` : ""}
                      </p>
                    )}
                  </div>
                  <span className={`px-3 py-1 rounded-full text-xs font-extrabold uppercase whitespace-nowrap ${style.badge}`}>
                    {t.clock === "late" ? "Late" : t.clock === "soon" ? "Hurry" : t.clock === "start-now" ? "Start now" : ord.status === "CONFIRMED" ? "New" : ord.status.replace(/_/g, " ")}
                  </span>
                </div>

                {t.clock !== "done" && (
                  <div className="mb-3 rounded-lg bg-neutral-950 px-3 py-2">
                    <p className={`font-mono text-3xl font-black tabular-nums ${t.clock === "late" ? "text-red-400" : t.clock === "soon" ? "text-amber-300" : "text-white"}`}>
                      {mmss(t.leftMs)}
                    </p>
                    <p className="text-xs text-neutral-400">
                      {t.clock === "late" ? `Was due at ${due}` : `Left · due at ${due}`}
                      {t.cookingMs != null ? ` · cooking for ${mmss(t.cookingMs)}` : ` · waiting ${mmss(t.waitingMs)}`}
                    </p>
                  </div>
                )}

                {ord.items?.length ? (
                  <ul className="space-y-1.5 text-sm">
                    {ord.items.map((i, n) => (
                      <li key={n} className="text-white">
                        <span className="font-extrabold text-[#F29F05]">{i.quantity}×</span> {i.name}
                        {i.extras.length > 0 && <span className="block pl-6 text-xs text-neutral-400">{i.extras.join(" · ")}</span>}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-neutral-300">{ord.itemsCount} dishes</p>
                )}
              </div>

              {step && (
                <button
                  type="button"
                  disabled={busyId === ord.id}
                  onClick={() => advanceOrderStatus(ord)}
                  className={`mt-5 w-full py-3 rounded-xl disabled:opacity-50 font-extrabold text-sm uppercase tracking-wider transition-colors ${
                    ord.status === "CONFIRMED" ? "bg-[#F29F05] text-[#2A0505] hover:bg-[#D98C00]" : "bg-neutral-800 hover:bg-neutral-700 text-white border border-neutral-700"
                  }`}
                >
                  {step.label}
                </button>
              )}
              {ord.status === "READY" && (!ord.fulfillmentType || ord.fulfillmentType === "DELIVERY") && (
                <p className="mt-5 text-xs text-neutral-500 text-center">Waiting for the rider</p>
              )}
            </div>
          );
        })}
      </div>

      {upcoming.length > 0 && (
        <div className="mt-8">
          <h4 className="text-sm font-extrabold text-white">Coming up ({upcoming.length})</h4>
          <p className="mb-3 text-xs text-neutral-500">
            Paid orders the customer asked us to cook later. Each one moves into the queue, with its own countdown and alarm, when it&apos;s due.
          </p>
          <ul className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {upcoming.map((o) => (
              <li key={o.id} className="rounded-xl border border-neutral-800 bg-neutral-900/60 p-4">
                <div className="flex items-start justify-between gap-2">
                  <p className="font-extrabold text-white">#{o.orderNumber.slice(-6)}</p>
                  <span className="rounded-full bg-violet-500/20 px-2.5 py-0.5 text-[11px] font-extrabold text-violet-200">Starts {startsAt(o.scheduledFor!)}</span>
                </div>
                <p className="text-xs font-bold text-neutral-400">
                  {o.fulfillmentType ? WHERE[o.fulfillmentType] : ""}
                  {manyBranches && o.branchName ? ` · ${o.branchName}` : ""}
                </p>
                <p className="mt-2 text-xs text-neutral-300">{o.items?.length ? o.items.map((i) => `${i.quantity}× ${i.name}`).join(", ") : `${o.itemsCount} dishes`}</p>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};
