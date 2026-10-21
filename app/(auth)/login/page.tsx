"use client";

import React, { Suspense, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { loginAction } from "@/actions/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

function LoginForm() {
  const router = useRouter();
  const callbackUrl = useSearchParams().get("callbackUrl") ?? undefined;
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    startTransition(async () => {
      const res = await loginAction({ email, password, callbackUrl });
      if (!res.success) {
        setError(res.error || "Login failed.");
      } else {
        router.push(res.redirectTo ?? "/");
        router.refresh();
      }
    });
  };

  return (
    <div>
      <h2 className="text-xl font-bold text-white mb-1">Welcome Back</h2>
      <p className="text-xs text-neutral-400 mb-6">
        Sign in to manage your orders or access staff controls.
      </p>

      {error && (
        <div className="mb-4 p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-400 text-xs font-medium">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label
            htmlFor="email"
            className="block text-xs font-semibold text-neutral-300 uppercase tracking-wider mb-1"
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
            className="h-10 px-3.5 py-2.5 rounded-xl bg-neutral-950/80 border border-[var(--glass-border)] text-white placeholder:text-neutral-600 text-sm focus-visible:ring-[#D1B3FF] focus-visible:border-[#D1B3FF]"
          />
        </div>

        <div>
          <label
            htmlFor="password"
            className="block text-xs font-semibold text-neutral-300 uppercase tracking-wider mb-1"
          >
            Password
          </label>
          <Input
            id="password"
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            className="h-10 px-3.5 py-2.5 rounded-xl bg-neutral-950/80 border border-[var(--glass-border)] text-white placeholder:text-neutral-600 text-sm focus-visible:ring-[#D1B3FF] focus-visible:border-[#D1B3FF]"
          />
        </div>

        <div className="text-right -mt-2">
          <Link href="/forgot-password" className="text-xs text-[#D1B3FF] font-semibold hover:underline">
            Forgot password?
          </Link>
        </div>

        <Button
          type="submit"
          disabled={isPending}
          className="w-full h-11 py-3 rounded-xl bg-[#D1B3FF] hover:bg-[#B388FF] text-[#121212] font-bold text-sm transition-colors cursor-pointer shadow-lg shadow-[#D1B3FF]/15 mt-2"
        >
          {isPending ? "Signing in..." : "Sign In"}
        </Button>
      </form>

      <div className="mt-6 pt-6 border-t border-[var(--glass-border)] text-center">
        <p className="text-xs text-[var(--brand-on-surface-muted)]">
          Don&apos;t have an account?{" "}
          <Link
            href="/sign-up"
            className="text-[#D1B3FF] font-semibold hover:underline"
          >
            Create an account
          </Link>
        </p>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
