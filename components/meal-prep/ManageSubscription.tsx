"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  cancelSubscriptionAction,
  pauseSubscriptionAction,
  resumeSubscriptionAction,
  skipNextDeliveryAction,
} from "@/actions/subscriptions";

interface View {
  id: string;
  status: "ACTIVE" | "PAUSED";
  mealsPerDelivery: number;
  frequencyLabel: string;
  total: number;
  nextDeliveryDate: string;
  deliveryAddress: string;
  cutoffHours: number;
  items: { title: string; quantity: number }[];
  upcoming: { date: string; status: "SCHEDULED" | "SKIPPED" | "CHARGED" | "FAILED" }[];
}

const naira = (n: number) => `₦${n.toLocaleString("en-NG", { maximumFractionDigits: 2 })}`;
const day = (iso: string) =>
  new Date(iso).toLocaleDateString("en-NG", { weekday: "long", day: "numeric", month: "long" });

const STATUS_LABEL: Record<string, string> = {
  SCHEDULED: "Scheduled",
  CHARGED: "Paid",
  SKIPPED: "Skipped",
  FAILED: "Payment failed",
};

export const ManageSubscription: React.FC<{ view: View }> = ({ view }) => {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [cancelled, setCancelled] = useState(false);

  const paused = view.status === "PAUSED";
  const card = { background: "var(--brand-surface)", border: "1px solid var(--glass-border)" };
  const muted = { color: "var(--brand-secondary-text)" };
  const strong = { color: "var(--brand-on-surface)" };

  const run = async (fn: () => Promise<string | void>) => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const msg = await fn();
      if (msg) setNotice(msg);
      // Server data is revalidated; reload to show the new state everywhere.
      setTimeout(() => window.location.reload(), 1200);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
      setBusy(false);
    }
  };

  if (cancelled) {
    return (
      <div className="max-w-md mx-auto py-20 text-center px-4">
        <h1 className="font-heading font-bold text-2xl mb-2" style={strong}>Your plan is cancelled.</h1>
        <p className="text-sm mb-6" style={muted}>Deliveries you've already paid for will still arrive. You're welcome back anytime.</p>
        <Link href="/" className="h-12 px-6 rounded-xl font-bold text-sm inline-flex items-center" style={{ background: "var(--brand-primary)", color: "var(--brand-on-primary)" }}>Back to menu</Link>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 py-10 space-y-5">
      <h1 className="font-heading font-bold text-3xl" style={strong}>Your meal plan</h1>

      {paused && (
        <div className="rounded-2xl p-4 flex items-center justify-between gap-4" style={{ background: "rgba(204,196,96,0.12)", border: "1px solid rgba(204,196,96,0.4)" }}>
          <p className="text-sm font-semibold" style={{ color: "#CCC460" }}>Your plan is paused. Resume anytime.</p>
          <button type="button" disabled={busy} onClick={() => run(async () => { const r = await resumeSubscriptionAction(view.id); return `Resumed. Next delivery: ${day(r.nextDeliveryDate)}.`; })} className="h-10 px-4 rounded-xl text-sm font-bold disabled:opacity-50" style={{ background: "#CCC460", color: "#121212" }}>
            Resume
          </button>
        </div>
      )}

      <section className="rounded-2xl p-6 space-y-3" style={card}>
        <p className="text-sm font-bold" style={strong}>
          {view.frequencyLabel} Plan · {view.mealsPerDelivery} meals · {naira(view.total)}
        </p>
        {!paused && <p className="text-sm" style={muted}>Next delivery: <strong style={strong}>{day(view.nextDeliveryDate)}</strong></p>}
        <p className="text-xs" style={muted}>Delivering to {view.deliveryAddress}</p>
        <ul className="text-sm pt-2 space-y-1" style={muted}>
          {view.items.map((i) => (
            <li key={i.title}>{i.quantity} × {i.title}</li>
          ))}
        </ul>
      </section>

      {!paused && (
        <section className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            disabled={busy}
            onClick={() => run(async () => { const r = await skipNextDeliveryAction(view.id); return `Delivery on ${day(r.skippedDate)} skipped. Your following delivery is unaffected.`; })}
            className="h-14 rounded-2xl font-bold text-sm disabled:opacity-50"
            style={{ background: "var(--brand-primary)", color: "var(--brand-on-primary)" }}
          >
            Skip Next Delivery
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => run(async () => { await pauseSubscriptionAction(view.id); return "Plan paused."; })}
            className="h-14 rounded-2xl font-bold text-sm disabled:opacity-50"
            style={{ background: "var(--brand-surface-high)", ...strong, border: "1px solid var(--glass-border)" }}
          >
            Pause Subscription
          </button>
        </section>
      )}
      {!paused && <p className="text-xs text-center" style={muted}>Changes close {view.cutoffHours} hours before each delivery.</p>}

      {notice && <p className="text-sm font-semibold text-center" style={{ color: "#4ade80" }}>{notice}</p>}
      {error && <p className="text-sm font-semibold text-center" style={{ color: "#f87171" }}>{error}</p>}

      {view.upcoming.length > 0 && (
        <section className="rounded-2xl p-6" style={card}>
          <h2 className="font-heading font-bold text-sm mb-3" style={strong}>Upcoming deliveries</h2>
          <ul className="space-y-2">
            {view.upcoming.map((c) => (
              <li key={c.date} className="flex justify-between text-sm">
                <span style={strong}>{day(c.date)}</span>
                <span className="font-bold" style={{ color: c.status === "SKIPPED" ? "var(--brand-secondary-text)" : c.status === "FAILED" ? "#f87171" : c.status === "CHARGED" ? "#4ade80" : "var(--brand-primary)" }}>
                  {STATUS_LABEL[c.status]}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="pt-4 text-center">
        {confirmCancel ? (
          <div className="space-y-2">
            <p className="text-sm" style={muted}>Cancel your plan? Deliveries already paid for will still arrive.</p>
            <div className="flex justify-center gap-4">
              <button type="button" disabled={busy} onClick={async () => { setBusy(true); try { await cancelSubscriptionAction(view.id); setCancelled(true); } catch (e) { setError(e instanceof Error ? e.message : "Could not cancel"); setBusy(false); } }} className="text-sm font-bold underline" style={{ color: "#f87171" }}>
                Yes, cancel my plan
              </button>
              <button type="button" onClick={() => setConfirmCancel(false)} className="text-sm font-bold" style={muted}>Keep my plan</button>
            </div>
          </div>
        ) : (
          <button type="button" onClick={() => setConfirmCancel(true)} className="text-xs font-semibold underline" style={muted}>
            Cancel subscription
          </button>
        )}
      </div>
    </div>
  );
};
