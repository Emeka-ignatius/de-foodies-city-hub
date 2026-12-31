"use client";

/**
 * "Save my details for next time", shown after a guest's payment has gone through.
 * One field: the customer picks a password and an account is made from the details they just gave. Optional, and the
 * order never depends on it.
 */

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { saveGuestDetailsAction } from "@/actions/guest-account";
import { InputField } from "./FulfillmentSelector";
import { VerifyEmailCode } from "@/components/auth/VerifyEmailCode";

export const SaveDetailsCard: React.FC<{ orderNumber: string; guestToken: string; email: string }> = ({ orderNumber, guestToken, email }) => {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [state, setState] = useState<"offer" | "saved" | "verify" | "skipped">("offer");

  if (state === "skipped") return null;

  if (state === "verify") {
    return (
      <div className="mb-6">
        <p className="mb-2 text-left text-sm font-bold" style={{ color: "var(--brand-on-surface)" }}>
          Saved. You&apos;re signed in.
        </p>
        <VerifyEmailCode email={email} justSent onVerified={() => router.refresh()} onSkip={() => setState("saved")} />
      </div>
    );
  }

  if (state === "saved") {
    return (
      <div role="status" className="w-full p-4 rounded-2xl mb-6 text-left text-sm" style={{ background: "var(--brand-surface)", border: "1px solid var(--brand-primary)", color: "var(--brand-on-surface)" }}>
        <p className="font-bold">Saved. You&apos;re signed in.</p>
        <p className="mt-1 text-xs" style={{ color: "var(--brand-secondary-text)" }}>
          Next time, sign in with {email} and your details will be ready.
        </p>
      </div>
    );
  }

  const save = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    const r = await saveGuestDetailsAction({ orderNumber, token: guestToken, password }).catch(() => null);
    setBusy(false);
    if (!r) return setError("Something went wrong. You can also create an account any time from Sign in.");
    if (!r.ok) return setError(r.error);
    setState(r.data.needsVerification ? "verify" : "saved");
    router.refresh(); // the header now knows they're signed in
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
      className="w-full p-4 rounded-2xl mb-6 text-left"
      style={{ background: "var(--brand-surface)", border: "1px solid var(--glass-border)" }}>
      <h2 className="font-heading font-bold text-sm" style={{ color: "var(--brand-on-surface)" }}>
        Save my details for next time
      </h2>
      <p className="mt-1 text-xs leading-relaxed" style={{ color: "var(--brand-secondary-text)" }}>
        Skip typing your name, phone and address on your next order. Choose a password and we&apos;ll make your account with {email}.
      </p>
      <div className="mt-3">
        <label htmlFor="save-details-password" className="sr-only">
          Choose a password
        </label>
        <InputField
          id="save-details-password"
          type="password"
          placeholder="Choose a password (8+ characters, a letter and a number)"
          value={password}
          onChange={setPassword}
          hasError={!!error}
          autoComplete="new-password"
          maxLength={72}
        />
        {error && (
          <p role="alert" className="mt-1 text-xs font-medium" style={{ color: "var(--brand-error)" }}>
            {error}
          </p>
        )}
      </div>
      <div className="mt-3 flex items-center gap-3">
        <button
          type="submit"
          disabled={busy || password.length < 8}
          className="h-11 flex-1 rounded-xl font-bold text-sm transition-opacity hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed"
          style={{ background: "var(--brand-primary)", color: "var(--brand-on-primary)" }}>
          {busy ? "Saving…" : "Save my details"}
        </button>
        <button type="button" onClick={() => setState("skipped")} className="h-11 px-3 text-sm font-semibold underline underline-offset-2" style={{ color: "var(--brand-secondary-text)" }}>
          No thanks
        </button>
      </div>
    </form>
  );
};
