"use client";

import React, { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { signUpAction, loginAction } from "@/actions/auth";
import { Role } from "@prisma/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export default function SignUpPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [phone, setPhone] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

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
        role: Role.CUSTOMER,
      });

      if (!res.success) {
        setError(res.error || "Failed to create account.");
        return;
      }

      // 2. Automatically sign them in
      const loginRes = await loginAction({ email, password });
      if (!loginRes.success) {
        router.push("/login");
      } else {
        router.push("/");
        router.refresh();
      }
    });
  };

  return (
    <div>
      <h2 className="text-xl font-bold text-white mb-1">Create Account</h2>
      <p className="text-xs text-neutral-400 mb-6">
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
            className="block text-xs font-semibold text-neutral-300 uppercase tracking-wider mb-1"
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
            className="h-10 px-3.5 py-2.5 rounded-xl bg-neutral-950/80 border-neutral-800 text-white placeholder:text-neutral-600 text-sm focus-visible:ring-amber-400"
          />
        </div>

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
            className="h-10 px-3.5 py-2.5 rounded-xl bg-neutral-950/80 border-neutral-800 text-white placeholder:text-neutral-600 text-sm focus-visible:ring-amber-400"
          />
        </div>

        <div>
          <label
            htmlFor="phone"
            className="block text-xs font-semibold text-neutral-300 uppercase tracking-wider mb-1"
          >
            Phone Number (Optional)
          </label>
          <Input
            id="phone"
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+234 800 000 0000"
            className="h-10 px-3.5 py-2.5 rounded-xl bg-neutral-950/80 border-neutral-800 text-white placeholder:text-neutral-600 text-sm focus-visible:ring-amber-400"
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
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="At least 6 characters"
            className="h-10 px-3.5 py-2.5 rounded-xl bg-neutral-950/80 border-neutral-800 text-white placeholder:text-neutral-600 text-sm focus-visible:ring-amber-400"
          />
        </div>

        <Button
          type="submit"
          disabled={isPending}
          className="w-full h-11 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-neutral-950 font-bold text-sm transition-colors cursor-pointer shadow-lg shadow-amber-400/10 mt-2"
        >
          {isPending ? "Creating Account..." : "Sign Up"}
        </Button>
      </form>

      <div className="mt-6 pt-6 border-t border-neutral-800/80 text-center">
        <p className="text-xs text-neutral-400">
          Already have an account?{" "}
          <Link
            href="/login"
            className="text-amber-400 font-semibold hover:underline"
          >
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
