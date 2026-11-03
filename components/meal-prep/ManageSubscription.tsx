"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  cancelSubscriptionAction,
  pauseSubscriptionAction,
  resumeSubscriptionAction,
  skipNextDeliveryAction,
  updateSubscriptionDishesAction,
} from "@/actions/subscriptions";
import { unwrap } from "@/lib/action-result";

interface View {
  id: string;
  status: "ACTIVE" | "PAUSED";
  mealsPerDelivery: number;
  frequencyLabel: string;
  total: number;
  nextDeliveryDate: string;
  deliveryAddress: string;
  cutoffHours: number;
  items: { menuItemId: string; title: string; quantity: number; available: boolean }[];
  menu: { id: string; title: string; category: string }[];
  dishesLocked: boolean;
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
  const [editing, setEditing] = useState(false);
  const [qty, setQty] = useState<Record<string, number>>({});

  const picked = Object.values(qty).reduce((a, b) => a + b, 0);
  const startEditing = () => {
    // Dishes the admin has since removed are dropped from the starting point so the customer picks replacements.
    setQty(Object.fromEntries(view.items.filter((i) => i.available).map((i) => [i.menuItemId, i.quantity])));
    setError(null);
    setEditing(true);
  };
  const bump = (id: string, delta: number) =>
    setQty((prev) => {
      if (delta > 0 && picked >= view.mealsPerDelivery) return prev;
      const next = Math.max(0, (prev[id] ?? 0) + delta);
      const copy = { ...prev, [id]: next };
      if (next === 0) delete copy[id];
      return copy;
    });
  const saveDishes = () =>
    run(async () => {
      unwrap(
        await updateSubscriptionDishesAction(
          view.id,
          Object.entries(qty).map(([menuItemId, quantity]) => ({ menuItemId, quantity }))
        )
      );
      return "Dishes updated.";
    });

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
          <button type="button" disabled={busy} onClick={() => run(async () => { const r = unwrap(await resumeSubscriptionAction(view.id)); return `Resumed. Next delivery: ${day(r.nextDeliveryDate)}.`; })} className="h-10 px-4 rounded-xl text-sm font-bold disabled:opacity-50" style={{ background: "#CCC460", color: "#121212" }}>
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
        {!editing && (
          <>
            <ul className="text-sm pt-2 space-y-1" style={muted}>
              {view.items.map((i) => (
                <li key={i.menuItemId}>
                  {i.quantity} × {i.title}
                  {!i.available && <span className="ml-2 text-xs font-bold" style={{ color: "#f87171" }}>No longer available: please swap</span>}
                </li>
              ))}
            </ul>
            {view.dishesLocked ? (
              <p className="text-xs pt-1" style={muted}>
                Your next delivery is already being prepared. You can change dishes again once it&apos;s on its way.
              </p>
            ) : (
              <button type="button" onClick={startEditing} className="text-sm font-bold underline pt-1" style={{ color: "var(--brand-primary)" }}>
                Change dishes
              </button>
            )}
          </>
        )}
      </section>

      {editing && (
        <section className="rounded-2xl p-6 space-y-4" style={card}>
          <div>
            <h2 className="font-heading font-bold text-lg" style={strong}>Change your dishes</h2>
            <p className="text-sm" style={muted}>
              Choose exactly <strong style={strong}>{view.mealsPerDelivery}</strong> meals. Chosen{" "}
              <strong style={{ color: picked === view.mealsPerDelivery ? "#4ade80" : "var(--brand-primary)" }}>{picked}</strong> of {view.mealsPerDelivery}.
              Applies to your next delivery that hasn&apos;t been locked in yet.
            </p>
          </div>
          <ul className="space-y-2">
            {view.menu.map((m) => {
              const n = qty[m.id] ?? 0;
              return (
                <li key={m.id} className="flex items-center justify-between rounded-xl px-3 py-2" style={{ background: "var(--brand-surface-high)" }}>
                  <span>
                    <span className="block text-sm font-bold" style={strong}>{m.title}</span>
                    <span className="block text-xs" style={muted}>{m.category}</span>
                  </span>
                  <span className="flex items-center gap-3">
                    <button type="button" aria-label={`Remove one ${m.title}`} disabled={n === 0} onClick={() => bump(m.id, -1)} className="h-9 w-9 rounded-lg font-bold disabled:opacity-30" style={{ border: "1px solid var(--glass-border)", ...strong }}>−</button>
                    <span className="w-5 text-center font-bold tabular-nums" style={strong}>{n}</span>
                    <button type="button" aria-label={`Add one ${m.title}`} disabled={picked >= view.mealsPerDelivery} onClick={() => bump(m.id, 1)} className="h-9 w-9 rounded-lg font-bold disabled:opacity-30" style={{ border: "1px solid var(--glass-border)", ...strong }}>+</button>
                  </span>
                </li>
              );
            })}
          </ul>
          <div className="flex gap-3">
            <button type="button" disabled={busy || picked !== view.mealsPerDelivery} onClick={saveDishes} className="h-11 px-5 rounded-xl text-sm font-bold disabled:opacity-40" style={{ background: "var(--brand-primary)", color: "var(--brand-on-primary)" }}>
              {picked === view.mealsPerDelivery ? "Save dishes" : `Choose ${view.mealsPerDelivery - picked} more`}
            </button>
            <button type="button" onClick={() => setEditing(false)} className="h-11 px-4 text-sm font-bold" style={muted}>Cancel</button>
          </div>
        </section>
      )}

      {!paused && (
        <section className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            disabled={busy}
            onClick={() => run(async () => { const r = unwrap(await skipNextDeliveryAction(view.id)); return `Delivery on ${day(r.skippedDate)} skipped. Your following delivery is unaffected.`; })}
            className="h-14 rounded-2xl font-bold text-sm disabled:opacity-50"
            style={{ background: "var(--brand-primary)", color: "var(--brand-on-primary)" }}
          >
            Skip Next Delivery
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => run(async () => { unwrap(await pauseSubscriptionAction(view.id)); return "Plan paused."; })}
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
              <button type="button" disabled={busy} onClick={async () => { setBusy(true); try { unwrap(await cancelSubscriptionAction(view.id)); setCancelled(true); } catch (e) { setError(e instanceof Error ? e.message : "Could not cancel"); setBusy(false); } }} className="text-sm font-bold underline" style={{ color: "#f87171" }}>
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
