"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { PublicMealPlan } from "@/lib/meal-plan-service";
import { computePlanPrice } from "@/lib/meal-plan-pricing";
import { openPaystackModal } from "@/lib/paystack";
import { startSubscriptionAction, verifySubscriptionPaymentAction } from "@/actions/subscriptions";
import { unwrap } from "@/lib/action-result";

const naira = (n: number) => `₦${n.toLocaleString("en-NG", { maximumFractionDigits: 2 })}`;
const DRAFT_KEY = "df_mealprep_draft";

type Step = "plan" | "meals" | "details" | "done";

interface Props {
  plan: PublicMealPlan;
  userEmail?: string | null;
  paystackPublicKey?: string;
}

export const MealPrepBuilder: React.FC<Props> = ({ plan, userEmail, paystackPublicKey }) => {
  const router = useRouter();
  const defaultTier = plan.tiers.find((t) => t.isPopular) ?? plan.tiers[0];
  const [step, setStep] = useState<Step>("plan");
  const [tierId, setTierId] = useState(defaultTier?.id);
  const [freqId, setFreqId] = useState(plan.frequencies[0]?.id);
  const [qty, setQty] = useState<Record<string, number>>({});
  const [address, setAddress] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [firstDelivery, setFirstDelivery] = useState<string | null>(null);

  const tier = plan.tiers.find((t) => t.id === tierId);
  const freq = plan.frequencies.find((f) => f.id === freqId);

  const price = useMemo(
    () =>
      tier && freq
        ? computePlanPrice({
            mealsPerWeek: tier.mealsPerWeek,
            weeksCovered: freq.weeksCovered,
            pricePerMeal: tier.pricePerMeal,
            discountPercent: freq.discountPercent,
            deliveryFee: plan.settings.deliveryFee,
          })
        : null,
    [tier, freq, plan.settings.deliveryFee]
  );

  const picked = Object.values(qty).reduce((a, b) => a + b, 0);
  const needed = price?.mealsPerDelivery ?? 0;

  // Restore a draft saved before the customer went off to sign in.
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(DRAFT_KEY);
      if (!raw) return;
      const d = JSON.parse(raw);
      if (plan.tiers.some((t) => t.id === d.tierId) && plan.frequencies.some((f) => f.id === d.freqId)) {
        setTierId(d.tierId);
        setFreqId(d.freqId);
        setQty(d.qty ?? {});
        setAddress(d.address ?? "");
        setPhone(d.phone ?? "");
        if (userEmail) setStep(d.step === "details" ? "details" : "meals");
      }
      sessionStorage.removeItem(DRAFT_KEY);
    } catch {
      // storage unavailable: start fresh
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (plan.tiers.length === 0 || plan.frequencies.length === 0) {
    return (
      <p className="text-center py-20 text-sm" style={{ color: "var(--brand-secondary-text)" }}>
        Meal plans are being set up. Check back shortly.
      </p>
    );
  }

  const changeTier = (id: string) => {
    setTierId(id);
    setQty({}); // the meal count changed, so the old selection no longer fits
  };
  const changeFreq = (id: string) => {
    setFreqId(id);
    setQty({});
  };

  const goSelectMeals = () => {
    if (!userEmail) {
      try {
        sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ tierId, freqId, qty, address, phone, step: "meals" }));
      } catch {
        // ignore
      }
      router.push("/login?callbackUrl=/subscriptions");
      return;
    }
    setStep("meals");
  };

  const setDish = (id: string, delta: number) =>
    setQty((prev) => {
      const next = Math.max(0, (prev[id] ?? 0) + delta);
      if (delta > 0 && picked >= needed) return prev;
      const copy = { ...prev, [id]: next };
      if (next === 0) delete copy[id];
      return copy;
    });

  const pay = async () => {
    setError(null);
    if (address.trim().length < 5) return setError("Please enter your delivery address");
    if (phone.trim().length < 10) return setError("Please enter a valid phone number");
    if (!tier || !freq) return;

    setBusy(true);
    try {
      const created = unwrap(await startSubscriptionAction({
        tierId: tier.id,
        frequencyId: freq.id,
        items: Object.entries(qty).map(([menuItemId, quantity]) => ({ menuItemId, quantity })),
        deliveryAddress: address,
        contactPhone: phone,
      }));

      await openPaystackModal({
        key: paystackPublicKey || "",
        email: created.email || userEmail || "",
        amount: created.totalKobo,
        // Unique per attempt so a retry after closing the popup never reuses a reference.
        ref: `SUB-${created.cycleId}-${Date.now()}`,
        metadata: { cycleId: created.cycleId, subscriptionId: created.subscriptionId },
        onSuccess: async (reference) => {
          try {
            unwrap(await verifySubscriptionPaymentAction(reference));
            setFirstDelivery(created.deliveryDate);
            setStep("done");
          } catch (e) {
            setError(e instanceof Error ? e.message : "We couldn't confirm your payment. If you were charged, contact support.");
          } finally {
            setBusy(false);
          }
        },
        onClose: () => {
          setBusy(false);
          setError("Payment was not completed. You can try again.");
        },
      });
    } catch (e) {
      setBusy(false);
      setError(e instanceof Error ? e.message : "Could not start your subscription");
    }
  };

  const card = { background: "var(--brand-surface)", border: "1px solid var(--glass-border)" };
  const muted = { color: "var(--brand-secondary-text)" };
  const strong = { color: "var(--brand-on-surface)" };
  const inputStyle = {
    background: "var(--brand-surface-high)",
    border: "1px solid var(--glass-border)",
    color: "var(--brand-on-surface)",
  };

  if (step === "done") {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center px-4 text-center max-w-md mx-auto">
        <h1 className="font-heading font-bold text-3xl mb-3" style={strong}>You&apos;re subscribed.</h1>
        <p className="text-sm mb-6" style={muted}>
          Your first delivery is on{" "}
          <strong style={strong}>
            {firstDelivery
              ? new Date(firstDelivery).toLocaleDateString("en-NG", { weekday: "long", day: "numeric", month: "long" })
              : "its way"}
          </strong>
          . We&apos;ve emailed you the details. You can pause, skip or cancel anytime.
        </p>
        <div className="flex gap-3">
          <Link href="/subscriptions/manage" className="h-12 px-6 rounded-xl font-bold text-sm inline-flex items-center" style={{ background: "var(--brand-primary)", color: "var(--brand-on-primary)" }}>
            Manage my plan
          </Link>
          <Link href="/" className="h-12 px-6 rounded-xl font-bold text-sm inline-flex items-center" style={{ background: "var(--brand-surface-high)", color: "var(--brand-on-surface)" }}>
            Back to menu
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 sm:py-14">
      <div className="text-center mb-10">
        <h1 className="font-heading font-bold text-3xl sm:text-4xl mb-3" style={strong}>Weekly meal plans, sorted.</h1>
        <p className="text-sm max-w-xl mx-auto" style={muted}>
          Practical, home-style Nigerian comfort. Build your plan, choose your schedule, and let us handle the cooking.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 space-y-6">
          {step === "plan" && (
            <>
              {/* 1. Meals per week */}
              <section className="rounded-2xl p-6" style={card}>
                <div className="flex items-center justify-between mb-5">
                  <h2 className="font-heading font-bold text-lg" style={strong}>1. Meals per Week</h2>
                  <span className="text-[11px] font-bold px-2.5 py-1 rounded-full" style={{ background: "rgba(209,179,255,0.2)", color: "var(--brand-primary)" }}>Step 1 of 3</span>
                </div>
                <div className="grid grid-cols-3 gap-3">
                  {plan.tiers.map((t) => {
                    const active = t.id === tierId;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => changeTier(t.id)}
                        aria-pressed={active}
                        className="relative rounded-xl py-5 flex flex-col items-center transition-all"
                        style={{
                          background: active ? "var(--brand-surface-high)" : "transparent",
                          border: `1px solid ${active ? "var(--brand-on-surface)" : "var(--glass-border)"}`,
                        }}
                      >
                        {t.isPopular && (
                          <span className="absolute -top-2 text-[9px] font-black uppercase px-2 py-0.5 rounded-full" style={{ background: "#CCC460", color: "#121212" }}>Popular</span>
                        )}
                        <span className="text-2xl font-extrabold" style={strong}>{t.mealsPerWeek}</span>
                        <span className="text-xs font-semibold" style={muted}>Meals</span>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* 2. Delivery schedule */}
              <section className="rounded-2xl p-6" style={card}>
                <div className="flex items-center justify-between mb-5">
                  <h2 className="font-heading font-bold text-lg" style={strong}>2. Delivery Schedule</h2>
                  <span className="text-[11px] font-bold px-2.5 py-1 rounded-full" style={{ background: "var(--brand-surface-high)", ...muted }}>Step 2 of 3</span>
                </div>
                <div className="space-y-3" role="radiogroup" aria-label="Delivery schedule">
                  {plan.frequencies.map((f) => {
                    const active = f.id === freqId;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => changeFreq(f.id)}
                        className="w-full flex items-center gap-4 rounded-xl px-4 py-3.5 text-left transition-all"
                        style={{
                          background: active ? "var(--brand-surface-high)" : "transparent",
                          border: `1px solid ${active ? "var(--brand-on-surface)" : "var(--glass-border)"}`,
                        }}
                      >
                        <span className="h-4 w-4 rounded-full shrink-0" style={{ border: "2px solid var(--brand-secondary-text)", background: active ? "var(--brand-primary)" : "transparent" }} />
                        <span className="flex-1">
                          <span className="block text-sm font-bold" style={strong}>{f.label}</span>
                          {f.description && <span className="block text-xs" style={muted}>{f.description}</span>}
                        </span>
                        <span className="text-xs font-bold" style={{ color: f.discountPercent > 0 ? "#4ade80" : "var(--brand-secondary-text)" }}>
                          {f.discountPercent > 0 ? `Save ${f.discountPercent}%` : "Standard"}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>

              {plan.menu.length > 0 && (
                <section className="rounded-2xl p-6" style={card}>
                  <h2 className="font-heading font-bold text-lg mb-1" style={strong}>On the Menu Next Week</h2>
                  <p className="text-xs mb-4" style={muted}>A sneak peek at what&apos;s cooking.</p>
                  <div className="flex gap-4 overflow-x-auto pb-2">
                    {plan.menu.map((m) => (
                      <article key={m.id} className="w-56 shrink-0 rounded-xl overflow-hidden" style={{ background: "var(--brand-surface-high)" }}>
                        {m.imageUrl && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={m.imageUrl} alt={m.title} className="h-32 w-full object-cover" />
                        )}
                        <div className="p-3">
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded" style={{ background: "rgba(255,255,255,0.08)", ...muted }}>{m.category}</span>
                          <h3 className="mt-2 text-sm font-bold" style={strong}>{m.title}</h3>
                          {m.description && <p className="text-xs line-clamp-2" style={muted}>{m.description}</p>}
                        </div>
                      </article>
                    ))}
                  </div>
                </section>
              )}
            </>
          )}

          {step === "meals" && (
            <section className="rounded-2xl p-6" style={card}>
              <div className="flex items-center justify-between mb-2">
                <h2 className="font-heading font-bold text-lg" style={strong}>3. Choose Your Meals</h2>
                <span className="text-[11px] font-bold px-2.5 py-1 rounded-full" style={{ background: "rgba(209,179,255,0.2)", color: "var(--brand-primary)" }}>Step 3 of 3</span>
              </div>
              <p className="text-sm mb-5" style={muted}>
                Pick <strong style={strong}>{needed}</strong> meals for each delivery. You&apos;ve chosen{" "}
                <strong style={{ color: picked === needed ? "#4ade80" : "var(--brand-primary)" }}>{picked}</strong> of {needed}.
              </p>
              {plan.menu.length === 0 ? (
                <p className="text-sm" style={muted}>No dishes are available for meal plans right now.</p>
              ) : (
                <ul className="space-y-3">
                  {plan.menu.map((m) => {
                    const n = qty[m.id] ?? 0;
                    return (
                      <li key={m.id} className="flex items-center gap-4 rounded-xl p-3" style={{ background: "var(--brand-surface-high)" }}>
                        {m.imageUrl && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={m.imageUrl} alt="" className="h-16 w-16 rounded-lg object-cover shrink-0" />
                        )}
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-bold truncate" style={strong}>{m.title}</p>
                          <p className="text-xs" style={muted}>{m.category}</p>
                        </div>
                        <div className="flex items-center gap-3">
                          <button type="button" aria-label={`Remove one ${m.title}`} disabled={n === 0} onClick={() => setDish(m.id, -1)} className="h-9 w-9 rounded-lg font-bold disabled:opacity-30" style={inputStyle}>−</button>
                          <span className="w-5 text-center font-bold tabular-nums" style={strong}>{n}</span>
                          <button type="button" aria-label={`Add one ${m.title}`} disabled={picked >= needed} onClick={() => setDish(m.id, 1)} className="h-9 w-9 rounded-lg font-bold disabled:opacity-30" style={inputStyle}>+</button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
              <button type="button" onClick={() => setStep("plan")} className="mt-5 text-xs font-bold underline" style={muted}>← Change plan</button>
            </section>
          )}

          {step === "details" && (
            <section className="rounded-2xl p-6 space-y-4" style={card}>
              <h2 className="font-heading font-bold text-lg" style={strong}>Delivery details</h2>
              <label className="block text-xs font-semibold uppercase tracking-wider" style={muted}>
                Delivery address
                <textarea value={address} onChange={(e) => setAddress(e.target.value)} rows={3} className="mt-1 w-full rounded-xl p-3 text-sm normal-case tracking-normal" style={inputStyle} placeholder="House number, street, area" />
              </label>
              <label className="block text-xs font-semibold uppercase tracking-wider" style={muted}>
                Contact phone
                <input value={phone} onChange={(e) => setPhone(e.target.value)} type="tel" className="mt-1 w-full h-11 rounded-xl px-3 text-sm normal-case tracking-normal" style={inputStyle} placeholder="+234…" />
              </label>
              <p className="text-xs" style={muted}>
                Your card is charged now for the first delivery and saved securely with Paystack for future deliveries. Pause, skip or cancel anytime.
              </p>
              <button type="button" onClick={() => setStep("meals")} className="text-xs font-bold underline" style={muted}>← Back to meals</button>
            </section>
          )}
        </div>

        {/* Plan summary */}
        <aside className="lg:col-span-4 lg:sticky lg:top-24">
          <div className="rounded-2xl p-6 space-y-4" style={card}>
            <h2 className="font-heading font-bold text-lg" style={strong}>Plan Summary</h2>
            {price && tier && freq && (
              <>
                <dl className="space-y-3 text-sm">
                  <div className="flex justify-between"><dt style={muted}>Base Plan ({price.mealsPerDelivery} Meals)</dt><dd className="font-bold tabular-nums" style={strong}>{naira(price.base)}</dd></div>
                  <div className="flex justify-between"><dt style={muted}>Frequency</dt><dd className="font-bold" style={strong}>{freq.label}</dd></div>
                  {price.discount > 0 && (
                    <div className="flex justify-between"><dt style={{ color: "#4ade80" }}>{freq.label} Discount ({freq.discountPercent}%)</dt><dd className="font-bold tabular-nums" style={{ color: "#4ade80" }}>-{naira(price.discount)}</dd></div>
                  )}
                  <div className="flex justify-between"><dt style={muted}>Delivery</dt><dd className="font-bold tabular-nums" style={strong}>{naira(price.deliveryFee)}</dd></div>
                </dl>
                <div className="pt-4 border-t" style={{ borderColor: "var(--glass-border)" }}>
                  <p className="text-[11px] font-bold uppercase tracking-wider" style={muted}>Total per delivery</p>
                  <p className="text-3xl font-extrabold tabular-nums" style={{ color: "var(--brand-primary)" }}>{naira(price.total)}</p>
                </div>

                {error && <p className="text-xs font-semibold" style={{ color: "#f87171" }}>{error}</p>}

                {step === "plan" && (
                  <button type="button" onClick={goSelectMeals} className="w-full h-12 rounded-xl font-bold text-sm transition-opacity hover:opacity-90" style={{ background: "var(--brand-primary)", color: "var(--brand-on-primary)" }}>
                    Select Meals →
                  </button>
                )}
                {step === "meals" && (
                  <button type="button" disabled={picked !== needed} onClick={() => setStep("details")} className="w-full h-12 rounded-xl font-bold text-sm disabled:opacity-40 disabled:cursor-not-allowed" style={{ background: "var(--brand-primary)", color: "var(--brand-on-primary)" }}>
                    {picked === needed ? "Continue →" : `Choose ${needed - picked} more`}
                  </button>
                )}
                {step === "details" && (
                  <button type="button" disabled={busy} onClick={pay} className="w-full h-12 rounded-xl font-bold text-sm disabled:opacity-50" style={{ background: "var(--brand-primary)", color: "var(--brand-on-primary)" }}>
                    {busy ? "Processing…" : `Pay ${naira(price.total)} & Subscribe`}
                  </button>
                )}
                <p className="text-[11px] text-center" style={muted}>Pause or cancel anytime. No hidden fees.</p>
              </>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
};
