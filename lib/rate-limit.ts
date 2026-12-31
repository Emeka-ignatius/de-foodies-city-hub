import { headers } from "next/headers";

/**
 * Fixed-window rate limiter kept in memory.
 *
 * Honest limits: on Vercel each warm instance keeps its own counts, so a determined attacker spread across many
 * instances gets more tries than the numbers below. It still stops the cheap, scripted abuse (password guessing from
 * one machine, form spam, burning Paystack/Google quota). For a hard global limit, back `hit()` with Upstash Redis or
 * Vercel KV: the call sites do not need to change.
 */

interface Bucket {
  count: number;
  resetAt: number;
}

const g = globalThis as unknown as { __rateLimitBuckets?: Map<string, Bucket> };
const buckets: Map<string, Bucket> = (g.__rateLimitBuckets ??= new Map());
const MAX_KEYS = 20_000;

export interface Limit {
  /** How many attempts are allowed per window */
  max: number;
  windowMs: number;
}

/** Counts one attempt against `key`. Returns false once the limit for the current window is used up. */
export function hit(key: string, limit: Limit, now = Date.now()): boolean {
  const b = buckets.get(key);
  if (!b || b.resetAt <= now) {
    if (buckets.size >= MAX_KEYS) sweep(now);
    buckets.set(key, { count: 1, resetAt: now + limit.windowMs });
    return true;
  }
  b.count += 1;
  return b.count <= limit.max;
}

/** Forget a key (e.g. after a successful login, so a person who finally typed the right password starts clean). */
export function clear(key: string) {
  buckets.delete(key);
}

function sweep(now: number) {
  for (const [k, b] of buckets) if (b.resetAt <= now) buckets.delete(k);
  // Still full of live keys: drop the oldest so memory stays bounded.
  while (buckets.size >= MAX_KEYS) buckets.delete(buckets.keys().next().value!);
}

/** Test helper */
export function resetRateLimits() {
  buckets.clear();
}

/**
 * The caller's IP. On Vercel the platform sets x-real-ip / x-forwarded-for itself, so the first entry is the real
 * client. Behind another proxy, make sure it overwrites (not appends to) these headers.
 */
export function ipFrom(h: Headers | { get(name: string): string | null }): string {
  const real = h.get("x-real-ip")?.trim();
  if (real) return real;
  const fwd = h.get("x-forwarded-for")?.split(",")[0]?.trim();
  return fwd || "unknown";
}

export async function clientIp(): Promise<string> {
  try {
    return ipFrom(await headers());
  } catch {
    return "unknown";
  }
}

/** Shared limits so every entry point to the same thing uses the same numbers. */
export const LIMITS = {
  /** Wrong-password guesses per account, from anywhere */
  loginPerAccount: { max: 10, windowMs: 15 * 60 * 1000 },
  /** Login attempts per IP, across all accounts (credential stuffing) */
  loginPerIp: { max: 30, windowMs: 15 * 60 * 1000 },
  signUpPerIp: { max: 5, windowMs: 60 * 60 * 1000 },
  passwordResetPerIp: { max: 5, windowMs: 15 * 60 * 1000 },
  /** Public lead / pre-order / soup / catering forms */
  publicFormPerIp: { max: 20, windowMs: 10 * 60 * 1000 },
  /** Calls that make us hit Paystack's verify API. Generous: dine-in guests share the restaurant's Wi-Fi IP. */
  paymentVerifyPerIp: { max: 60, windowMs: 10 * 60 * 1000 },
  /** Creating orders. Same shared-IP caveat as above. */
  orderCreatePerIp: { max: 60, windowMs: 10 * 60 * 1000 },
  /** Guest orders started under one email address */
  guestOrderPerEmail: { max: 12, windowMs: 60 * 60 * 1000 },
  /** Trying promo codes: enough for typos, too few for guessing */
  promoCheckPerIp: { max: 30, windowMs: 10 * 60 * 1000 },
  /** "Save my details" after a guest order: it creates an account */
  guestAccountPerIp: { max: 5, windowMs: 60 * 60 * 1000 },
  /** Entering the emailed 6-digit code. The code itself also burns after 5 wrong tries. */
  verifyCodePerUser: { max: 10, windowMs: 15 * 60 * 1000 },
  verifyCodePerIp: { max: 30, windowMs: 15 * 60 * 1000 },
  /** Asking for a new code (each one sends an email) */
  resendCodePerUser: { max: 5, windowMs: 60 * 60 * 1000 },
  resendCodePerIp: { max: 15, windowMs: 60 * 60 * 1000 },
} satisfies Record<string, Limit>;
