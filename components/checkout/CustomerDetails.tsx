"use client";

/**
 * CustomerDetails
 * Who the order is for. A guest fills in name, phone and email (no account needed); a signed-in customer sees theirs
 * filled in, with the email locked to their account. The deals checkbox is opt-in and never pre-ticked.
 */

import React from "react";
import Link from "next/link";
import { FieldWrapper, InputField } from "./FulfillmentSelector";

export interface CustomerData {
  name: string;
  phone: string;
  email: string;
  /** "Send me deals by WhatsApp or email" */
  marketing: boolean;
}

export type CustomerErrors = Partial<Record<"name" | "phone" | "email", string>>;

interface Props {
  value: CustomerData;
  onChange: (data: CustomerData) => void;
  errors: CustomerErrors;
  /** Signed in: the email comes from the account and can't be changed here */
  signedIn: boolean;
}

export const CustomerDetails: React.FC<Props> = ({ value, onChange, errors, signedIn }) => {
  const set = <K extends keyof CustomerData>(key: K, v: CustomerData[K]) => onChange({ ...value, [key]: v });

  return (
    <div className="rounded-2xl p-5" style={{ background: "var(--brand-surface)", border: "1px solid var(--glass-border)" }}>
      <div className="flex items-baseline justify-between gap-3 mb-4">
        <h3 className="font-heading font-bold text-sm" style={{ color: "var(--brand-on-surface)" }}>
          Your details
        </h3>
        {!signedIn && (
          <Link href="/login?callbackUrl=/checkout" className="text-xs font-bold underline underline-offset-2" style={{ color: "var(--brand-primary)" }}>
            Have an account? Sign in
          </Link>
        )}
      </div>

      <div className="space-y-4">
        <FieldWrapper label="Full name" error={errors.name} field="name" htmlFor="checkout-name">
          <InputField id="checkout-name" placeholder="Ada Obi" value={value.name} onChange={(v) => set("name", v)} hasError={!!errors.name} autoComplete="name" maxLength={80} />
        </FieldWrapper>

        <FieldWrapper label="Phone (WhatsApp or calls)" error={errors.phone} field="phone" htmlFor="checkout-phone">
          <InputField
            id="checkout-phone"
            placeholder="0801 234 5678"
            value={value.phone}
            onChange={(v) => set("phone", v)}
            hasError={!!errors.phone}
            type="tel"
            autoComplete="tel"
            maxLength={25}
          />
        </FieldWrapper>

        <FieldWrapper label="Email" error={errors.email} field="email" htmlFor="checkout-email">
          <InputField
            id="checkout-email"
            placeholder="you@example.com"
            value={value.email}
            onChange={(v) => set("email", v)}
            hasError={!!errors.email}
            type="email"
            autoComplete="email"
            disabled={signedIn}
            maxLength={254}
          />
          <p className="mt-1 text-[11px]" style={{ color: "var(--brand-secondary-text)" }}>
            {signedIn ? "From your account." : "Your receipt and order updates go here."}
          </p>
        </FieldWrapper>

        {/* Opt-in: unticked until the customer ticks it */}
        <label className="flex items-start gap-3 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={value.marketing}
            onChange={(e) => set("marketing", e.target.checked)}
            className="mt-0.5 h-5 w-5 shrink-0"
            style={{ accentColor: "var(--brand-primary)" }}
          />
          <span className="text-sm leading-snug" style={{ color: "var(--brand-on-surface)" }}>
            Send me deals by WhatsApp or email
            <span className="block text-[11px]" style={{ color: "var(--brand-secondary-text)" }}>
              Optional. We only message you about offers and new dishes, and you can say stop any time.
            </span>
          </span>
        </label>
      </div>
    </div>
  );
};
