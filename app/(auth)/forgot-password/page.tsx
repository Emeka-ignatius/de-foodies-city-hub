"use client";

import React, { useState, useTransition } from "react";
import Link from "next/link";
import { requestPasswordResetAction } from "@/actions/password-reset";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [isPending, startTransition] = useTransition();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      await requestPasswordResetAction(email);
      setSent(true);
    });
  };

  return (
    <div>
      <h2 className="text-xl font-bold text-[var(--brand-on-surface)] mb-1">Forgot your password?</h2>
      <p className="text-xs text-[var(--brand-secondary-text)] mb-6">
        Enter your email and we&apos;ll send you a link to choose a new one.
      </p>

      {sent ? (
        <div className="p-4 rounded-xl bg-[#F29F05]/10 border border-[#F29F05]/30 text-sm text-[var(--brand-secondary-text)]">
          If an account exists for <strong>{email}</strong>, a reset link is on its way. It expires in 1 hour.
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="email"
              className="block text-xs font-semibold text-[var(--brand-secondary-text)] uppercase tracking-wider mb-1"
            >
              Email Address
            </label>
            <Input
              id="email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="h-10 px-3.5 py-2.5 rounded-xl bg-[var(--brand-surface-high)] border border-[var(--glass-border)] text-[var(--brand-on-surface)] placeholder:text-[var(--brand-secondary-text)]/60 text-sm focus-visible:ring-[#F29F05] focus-visible:border-[#F29F05]"
            />
          </div>
          <Button
            type="submit"
            disabled={isPending}
            className="w-full h-11 py-3 rounded-xl bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-dim)] text-[var(--brand-on-primary)] font-bold text-sm transition-colors cursor-pointer"
          >
            {isPending ? "Sending..." : "Send Reset Link"}
          </Button>
        </form>
      )}

      <div className="mt-6 pt-6 border-t border-[var(--glass-border)] text-center">
        <Link href="/login" className="text-xs text-[var(--brand-primary)] font-semibold hover:underline">
          ← Back to sign in
        </Link>
      </div>
    </div>
  );
}
