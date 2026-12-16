"use client";

import React from "react";
import { toast } from "sonner";
import type { ReferralOffer } from "@/lib/referral-service";

const naira = (n: number) => `₦${n.toLocaleString("en-NG")}`;

async function copy(text: string, what: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(`${what} copied`);
  } catch {
    toast.error("Couldn't copy. Press and hold the code to copy it.");
  }
}

interface Props {
  offer: ReferralOffer | null;
  rewards: { code: string; amount: number; minOrder: number | null; endsAt: string }[];
}

/** On "My Orders": thank-you codes they can spend, then the offer to share. Shows nothing when there's neither. */
export const ReferralCard: React.FC<Props> = ({ offer, rewards }) => {
  if (!offer && rewards.length === 0) return null;
  const panel = { background: "var(--brand-surface)", color: "var(--brand-on-surface)" };
  const share = offer && `I order my food from De-Foodies City Hub. Get ${naira(offer.friendAmount)} off your first order with my code ${offer.code}: ${offer.link}`;

  return (
    <div className="mb-8 space-y-4">
      {rewards.map((r) => (
        <div key={r.code} className="rounded-xl border border-[var(--brand-primary)] p-4" style={panel}>
          <p className="font-bold">You have {naira(r.amount)} off your next order</p>
          <p className="mt-1 text-sm" style={{ color: "var(--brand-secondary-text)" }}>
            Use <button type="button" onClick={() => copy(r.code, "Code")} className="font-bold underline underline-offset-2" style={{ color: "var(--brand-on-surface)" }}>{r.code}</button> at checkout
            {r.minOrder ? ` on food worth ${naira(r.minOrder)} or more` : ""}, by {new Date(r.endsAt).toLocaleDateString("en-NG", { day: "numeric", month: "long", timeZone: "Africa/Lagos" })}.
          </p>
        </div>
      ))}

      {offer && share && (
        <section className="rounded-xl border border-[var(--glass-border)] p-5" style={panel} aria-labelledby="referral-title">
          <h2 id="referral-title" className="font-heading text-xl font-bold">
            Give {naira(offer.friendAmount)}, get {naira(offer.rewardAmount)}
          </h2>
          <p className="mt-1 text-sm leading-relaxed" style={{ color: "var(--brand-secondary-text)" }}>
            Your friend gets {naira(offer.friendAmount)} off their first order{offer.minOrder ? ` of ${naira(offer.minOrder)} or more` : ""}. When it&apos;s delivered, we email you {naira(offer.rewardAmount)} off your next one.
          </p>
          <p className="mt-4 select-all text-2xl font-black tracking-widest">{offer.code}</p>
          <div className="mt-4 flex flex-wrap gap-3">
            <a
              href={`https://wa.me/?text=${encodeURIComponent(share)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-11 items-center rounded-xl px-5 text-sm font-bold"
              style={{ background: "var(--brand-primary)", color: "var(--brand-on-primary)" }}
            >
              Share on WhatsApp
            </a>
            <button type="button" onClick={() => copy(offer.link, "Link")} className="h-11 rounded-xl border border-[var(--brand-outline-variant)] px-5 text-sm font-bold">
              Copy link
            </button>
          </div>
        </section>
      )}
    </div>
  );
};
