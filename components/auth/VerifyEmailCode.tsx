"use client";

/**
 * "Enter the 6-digit code we emailed you". Used after sign-up, after "Save my details", and as a small prompt on
 * the orders page. Needs a signed-in person. Always skippable, so it never gets in the way of ordering.
 */

import React, { useEffect, useState } from "react";
import { resendVerificationCodeAction, verifyEmailCodeAction } from "@/actions/email-verification";

const COOLDOWN_SECONDS = 60;

export const VerifyEmailCode: React.FC<{
  email: string;
  /** Called after a correct code. `linked` is how many earlier orders were attached. */
  onVerified?: (linked: number) => void;
  /** Shows a "Skip for now" button when given. */
  onSkip?: () => void;
  /** Already sent when the account was just made: start the resend countdown right away. */
  justSent?: boolean;
}> = ({ email, onVerified, onSkip, justSent = false }) => {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(justSent ? COOLDOWN_SECONDS : 0);
  const [result, setResult] = useState<{ linked: number } | null>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  if (result) {
    return (
      <div role="status" className="w-full p-4 rounded-2xl text-left text-sm" style={{ background: "var(--brand-surface)", border: "1px solid var(--brand-primary)", color: "var(--brand-on-surface)" }}>
        <p className="font-bold">{result.linked > 0 ? "Done. Your earlier orders are now in your account." : "Email confirmed."}</p>
      </div>
    );
  }

  const submit = async () => {
    if (busy || code.length !== 6) return;
    setBusy(true);
    setError(null);
    const r = await verifyEmailCodeAction(code).catch(() => null);
    setBusy(false);
    if (!r) return setError("Something went wrong. Please try again.");
    if (!r.ok) return setError(r.error);
    setResult({ linked: r.data.linked });
    onVerified?.(r.data.linked);
  };

  const resend = async () => {
    if (cooldown > 0) return;
    setCooldown(COOLDOWN_SECONDS);
    setError(null);
    const r = await resendVerificationCodeAction().catch(() => null);
    setNotice(r && r.ok ? r.data.message : "Something went wrong. Please try again in a moment.");
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      className="w-full p-4 rounded-2xl text-left"
      style={{ background: "var(--brand-surface)", border: "1px solid var(--glass-border)" }}>
      <h2 className="font-heading font-bold text-sm" style={{ color: "var(--brand-on-surface)" }}>
        Enter the 6-digit code we emailed you
      </h2>
      <p className="mt-1 text-xs leading-relaxed" style={{ color: "var(--brand-secondary-text)" }}>
        We sent it to {email}. It confirms the email is yours and brings in any earlier orders you placed with it.
      </p>
      <label htmlFor="verify-email-code" className="sr-only">
        6-digit code
      </label>
      <input
        id="verify-email-code"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9]*"
        maxLength={6}
        placeholder="123456"
        value={code}
        onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
        className="mt-3 h-11 w-full rounded-xl px-3.5 text-center text-lg font-bold tracking-[0.5em] outline-none"
        style={{ background: "var(--brand-surface-high)", border: "1px solid var(--glass-border)", color: "var(--brand-on-surface)" }}
      />
      {error && (
        <p role="alert" className="mt-1 text-xs font-medium" style={{ color: "var(--brand-error)" }}>
          {error}
        </p>
      )}
      {notice && !error && (
        <p role="status" className="mt-1 text-xs" style={{ color: "var(--brand-secondary-text)" }}>
          {notice}
        </p>
      )}
      <div className="mt-3 flex items-center gap-3">
        <button
          type="submit"
          disabled={busy || code.length !== 6}
          className="h-11 flex-1 rounded-xl font-bold text-sm transition-opacity hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed"
          style={{ background: "var(--brand-primary)", color: "var(--brand-on-primary)" }}>
          {busy ? "Checking…" : "Confirm email"}
        </button>
        {onSkip && (
          <button type="button" onClick={onSkip} className="h-11 px-3 text-sm font-semibold underline underline-offset-2" style={{ color: "var(--brand-secondary-text)" }}>
            Skip for now
          </button>
        )}
      </div>
      <button
        type="button"
        onClick={resend}
        disabled={cooldown > 0}
        className="mt-3 text-xs font-semibold underline underline-offset-2 disabled:no-underline disabled:opacity-60"
        style={{ color: "var(--brand-secondary-text)" }}>
        {cooldown > 0 ? `Send a new code in ${cooldown}s` : "Send me a new code"}
      </button>
    </form>
  );
};
