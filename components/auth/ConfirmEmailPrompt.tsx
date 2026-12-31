"use client";

/** Small, non-blocking prompt on the orders page for people who haven't confirmed their email yet. */

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { resendVerificationCodeAction } from "@/actions/email-verification";
import { VerifyEmailCode } from "./VerifyEmailCode";

export const ConfirmEmailPrompt: React.FC<{ email: string }> = ({ email }) => {
  const router = useRouter();
  const [step, setStep] = useState<"prompt" | "code" | "hidden">("prompt");
  const [busy, setBusy] = useState(false);

  if (step === "hidden") return null;

  if (step === "code") {
    return (
      <div className="mb-6">
        <VerifyEmailCode email={email} justSent onVerified={() => router.refresh()} onSkip={() => setStep("hidden")} />
      </div>
    );
  }

  const start = async () => {
    setBusy(true);
    await resendVerificationCodeAction().catch(() => null);
    setBusy(false);
    setStep("code");
  };

  return (
    <div className="mb-6 flex flex-wrap items-center gap-3 rounded-xl p-3 text-sm" style={{ background: "var(--brand-surface)", border: "1px solid var(--glass-border)", color: "var(--brand-on-surface)" }}>
      <span className="flex-1 min-w-[12rem]">Confirm your email to see earlier orders.</span>
      <button type="button" onClick={start} disabled={busy} className="h-9 rounded-lg px-3 font-bold disabled:opacity-60" style={{ background: "var(--brand-primary)", color: "var(--brand-on-primary)" }}>
        {busy ? "Sending…" : "Email me a code"}
      </button>
    </div>
  );
};
