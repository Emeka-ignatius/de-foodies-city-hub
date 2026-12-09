"use client";

import React, { Suspense, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { resetPasswordAction } from "@/actions/password-reset";
import { Button } from "@/components/ui/button";
import { PasswordInput } from "@/components/ui/password-input";

function ResetPasswordForm() {
  const router = useRouter();
  const token = useSearchParams().get("token") ?? "";
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [isPending, startTransition] = useTransition();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password !== confirm) {
      setError("Passwords do not match.");
      return;
    }
    startTransition(async () => {
      const res = await resetPasswordAction(token, password);
      if (!res.success) {
        setError(res.error ?? "Could not reset password.");
        return;
      }
      setDone(true);
      setTimeout(() => router.push("/login"), 2000);
    });
  };

  if (done) {
    return (
      <div className="p-4 rounded-xl bg-[#F29F05]/10 border border-[#F29F05]/30 text-sm text-[var(--brand-secondary-text)]">
        Password updated. Redirecting you to sign in…
      </div>
    );
  }

  const inputClass =
    "h-10 px-3.5 py-2.5 rounded-xl bg-[var(--brand-surface-high)] border border-[var(--glass-border)] text-[var(--brand-on-surface)] placeholder:text-[var(--brand-secondary-text)]/60 text-sm focus-visible:ring-[#F29F05] focus-visible:border-[#F29F05]";

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && (
        <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-400 text-xs font-medium">
          {error}{" "}
          {error.includes("expired") && (
            <Link href="/forgot-password" className="underline">
              Request a new link
            </Link>
          )}
        </div>
      )}
      <div>
        <label htmlFor="password" className="block text-xs font-semibold text-[var(--brand-secondary-text)] uppercase tracking-wider mb-1">
          New Password
        </label>
        <PasswordInput id="password" required minLength={8} maxLength={72} value={password} onChange={(e) => setPassword(e.target.value)} className={inputClass} />
      </div>
      <div>
        <label htmlFor="confirm" className="block text-xs font-semibold text-[var(--brand-secondary-text)] uppercase tracking-wider mb-1">
          Confirm Password
        </label>
        <PasswordInput id="confirm" required minLength={8} maxLength={72} value={confirm} onChange={(e) => setConfirm(e.target.value)} className={inputClass} />
      </div>
      <Button
        type="submit"
        disabled={isPending || !token}
        className="w-full h-11 py-3 rounded-xl bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-dim)] text-[var(--brand-on-primary)] font-bold text-sm transition-colors cursor-pointer"
      >
        {isPending ? "Saving..." : "Set New Password"}
      </Button>
    </form>
  );
}

export default function ResetPasswordPage() {
  return (
    <div>
      <h2 className="text-xl font-bold text-[var(--brand-on-surface)] mb-1">Choose a new password</h2>
      <p className="text-xs text-[var(--brand-secondary-text)] mb-6">Pick something you haven&apos;t used before.</p>
      <Suspense>
        <ResetPasswordForm />
      </Suspense>
    </div>
  );
}
