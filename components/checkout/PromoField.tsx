"use client";

import React, { useState } from "react";
import type { Promo } from "@/hooks/use-promo";
import { describeTerms } from "@/lib/promo-terms";

const DEFAULT_TONE = { ink: "var(--brand-on-surface)", muted: "var(--brand-secondary-text)", error: "var(--brand-error)", good: "var(--brand-success)" };
const DEFAULT_INPUT =
  "h-11 w-full rounded-xl border border-[var(--brand-outline-variant)] bg-[var(--brand-surface-high)] px-3.5 text-sm text-[var(--brand-on-surface)] outline-none focus:border-[var(--brand-primary)]";

/** "Have a promo code?" Closed until tapped, so people without one aren't sent off looking for it. */
export const PromoField: React.FC<{ promo: Promo; inputClassName?: string; tone?: typeof DEFAULT_TONE }> = ({ promo, inputClassName = DEFAULT_INPUT, tone = DEFAULT_TONE }) => {
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState("");
  const { applied, error, busy, discount, shortBy } = promo;

  if (applied) {
    return (
      <div className="mb-4 flex items-start justify-between gap-3 text-sm" role="status" data-testid="promo-applied">
        <div>
          <p className="font-bold" style={{ color: discount > 0 ? tone.good : tone.ink }}>
            {discount > 0 ? `✓ ${applied.code} applied` : applied.code}
          </p>
          <p className="mt-0.5 text-xs" style={{ color: tone.muted }}>
            {shortBy > 0 ? `Add ₦${Math.ceil(shortBy).toLocaleString("en-NG")} more food to use this code.` : describeTerms(applied)}
          </p>
        </div>
        <button type="button" onClick={promo.remove} className="shrink-0 py-1 text-xs font-bold underline underline-offset-2" style={{ color: tone.muted }} aria-label={`Remove the code ${applied.code}`}>
          Remove
        </button>
      </div>
    );
  }

  if (!open && !error) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="mb-4 py-1 text-sm font-bold underline underline-offset-4" style={{ color: tone.ink }}>
        Have a promo or referral code?
      </button>
    );
  }

  return (
    <div className="mb-4">
      <label className="text-xs font-bold" style={{ color: tone.muted }} htmlFor="promo-code">
        Promo or referral code
      </label>
      <div className="mt-1.5 flex gap-2">
        <input
          id="promo-code"
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            e.preventDefault();
            void promo.apply(code);
          }}
          autoFocus={open}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          maxLength={24}
          aria-invalid={!!error}
          aria-describedby={error ? "promo-error" : undefined}
          className={inputClassName}
          style={{ color: tone.ink }}
        />
        <button
          type="button"
          onClick={() => void promo.apply(code)}
          disabled={busy || !code.trim()}
          className="h-11 shrink-0 rounded-xl border px-4 text-sm font-bold disabled:opacity-50"
          style={{ color: tone.ink, borderColor: tone.muted }}
        >
          {busy ? "Checking…" : "Apply"}
        </button>
      </div>
      {error && (
        <p id="promo-error" role="alert" className="mt-1.5 text-xs font-medium" style={{ color: tone.error }}>
          {error}
        </p>
      )}
    </div>
  );
};
