"use client";

import React, { Suspense, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { signUpAction, loginAction } from "@/actions/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { VerifyEmailCode } from "@/components/auth/VerifyEmailCode";

function SignUpForm() {
  const router = useRouter();
  const callbackUrl = useSearchParams().get("callbackUrl") ?? undefined;
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [phone, setPhone] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  // After sign-up, if we emailed a code: where to go once they enter it or skip.
  const [verifyStep, setVerifyStep] = useState<{ redirectTo: string } | null>(null);
  const [verified, setVerified] = useState(false);

  const finish = (to: string) => {
    router.push(to);
    router.refresh();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    startTransition(async () => {
      // 1. Create Account
      const res = await signUpAction({
        name,
        email,
        password,
        phone: phone || undefined,
      });

      if (!res.success) {
        setError(res.error || "Failed to create account.");
        return;
      }

      // 2. Automatically sign them in
      const loginRes = await loginAction({ email, password, callbackUrl });
      if (!loginRes.success) {
        router.push("/login");
      } else if (res.needsVerification) {
        // 3. They're signed in; offer the code step (skippable) before moving on.
        setVerifyStep({ redirectTo: loginRes.redirectTo ?? "/" });
      } else {
        finish(loginRes.redirectTo ?? "/");
      }
    });
  };

  if (verifyStep) {
    return (
      <div>
        <h2 className="text-xl font-bold text-[var(--brand-on-surface)] mb-1">Confirm your email</h2>
        <p className="text-xs text-[var(--brand-secondary-text)] mb-6">Your account is ready. One quick step, and you can skip it.</p>
        <VerifyEmailCode email={email.trim().toLowerCase()} justSent onVerified={() => setVerified(true)} onSkip={() => finish(verifyStep.redirectTo)} />
        {verified && (
          <Button onClick={() => finish(verifyStep.redirectTo)} className="w-full h-11 mt-4 rounded-xl bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-dim)] text-[var(--brand-on-primary)] font-bold text-sm">
            Continue
          </Button>
        )}
      </div>
    );
  }

  return (
    <div>
      <h2 className="text-xl font-bold text-[var(--brand-on-surface)] mb-1">Create Account</h2>
      <p className="text-xs text-[var(--brand-secondary-text)] mb-6">
        Join De-Foodies City Hub for instant orders and seamless checkout.
      </p>

      {error && (
        <div className="mb-4 p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-400 text-xs font-medium">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label
            htmlFor="name"
            className="block text-xs font-semibold text-[var(--brand-secondary-text)] uppercase tracking-wider mb-1"
          >
            Full Name
          </label>
          <Input
            id="name"
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="John Doe"
            className="h-10 px-3.5 py-2.5 rounded-xl bg-[var(--brand-surface-high)] border border-[var(--glass-border)] text-[var(--brand-on-surface)] placeholder:text-[var(--brand-secondary-text)]/60 text-sm focus-visible:ring-[#F29F05] focus-visible:border-[#F29F05]"
          />
        </div>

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

        <div>
          <label
            htmlFor="phone"
            className="block text-xs font-semibold text-[var(--brand-secondary-text)] uppercase tracking-wider mb-1"
          >
            Phone Number (Optional)
          </label>
          <Input
            id="phone"
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+234 800 000 0000"
            className="h-10 px-3.5 py-2.5 rounded-xl bg-[var(--brand-surface-high)] border border-[var(--glass-border)] text-[var(--brand-on-surface)] placeholder:text-[var(--brand-secondary-text)]/60 text-sm focus-visible:ring-[#F29F05] focus-visible:border-[#F29F05]"
          />
        </div>

        <div>
          <label
            htmlFor="password"
            className="block text-xs font-semibold text-[var(--brand-secondary-text)] uppercase tracking-wider mb-1"
          >
            Password
          </label>
          <PasswordInput
            id="password"
            required
            minLength={8} maxLength={72}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="8+ characters, a letter and a number"
            className="h-10 px-3.5 py-2.5 rounded-xl bg-[var(--brand-surface-high)] border border-[var(--glass-border)] text-[var(--brand-on-surface)] placeholder:text-[var(--brand-secondary-text)]/60 text-sm focus-visible:ring-[#F29F05] focus-visible:border-[#F29F05]"
          />
        </div>

        <Button
          type="submit"
          disabled={isPending}
          className="w-full h-11 py-3 rounded-xl bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-dim)] text-[var(--brand-on-primary)] font-bold text-sm transition-colors cursor-pointer shadow-lg shadow-[#F29F05]/15 mt-2"
        >
          {isPending ? "Creating Account..." : "Sign Up"}
        </Button>
      </form>

      <div className="mt-6 pt-6 border-t border-[var(--glass-border)] text-center">
        <p className="text-xs text-[var(--brand-on-surface-muted)]">
          Already have an account?{" "}
          <Link
            href="/login"
            className="text-[var(--brand-primary)] font-semibold hover:underline"
          >
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}

export default function SignUpPage() {
  return (
    <Suspense>
      <SignUpForm />
    </Suspense>
  );
}
