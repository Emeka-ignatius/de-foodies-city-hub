import { describe, it, expect, vi, beforeEach } from "vitest";
import { createHmac } from "crypto";
import { Role } from "@prisma/client";

const { mockDb } = vi.hoisted(() => ({
  mockDb: { user: { findUnique: vi.fn(), create: vi.fn() } },
}));
vi.mock("../../lib/db", () => ({ db: mockDb }));
vi.mock("../../auth", () => ({ signIn: vi.fn(), signOut: vi.fn(), handlers: {}, auth: vi.fn() }));
vi.mock("next-auth", () => ({ default: vi.fn(), AuthError: class AuthError extends Error {} }));
vi.mock("../../lib/order-service", () => ({ markOrderPaid: vi.fn() }));
vi.mock("../../lib/subscription-service", () => ({ activateFromPayment: vi.fn() }));

import { signUpAction } from "../../actions/auth";
import { hit, clear, ipFrom, resetRateLimits } from "../../lib/rate-limit";
import { PasswordSchema, passwordFingerprint } from "../../lib/password-policy";
import { newOrderNumber } from "../../lib/order-number";
import { verifyPaystackSignature } from "../../app/api/webhooks/payment/route";

beforeEach(() => {
  vi.clearAllMocks();
  resetRateLimits();
});

describe("mass assignment: sign-up cannot set privileged fields", () => {
  for (const extra of [{ role: "ADMIN" }, { role: "SYSTEM_ADMIN" }, { isAdmin: true }, { isActive: true }, { id: "attacker-chosen" }]) {
    it(`refuses a sign-up carrying ${JSON.stringify(extra)}`, async () => {
      mockDb.user.findUnique.mockResolvedValue(null);
      const res = await signUpAction({ email: "u51@x.com", password: "SpongeB0b!", name: "User 51", ...extra } as never);
      expect(res.success).toBe(false);
      expect(mockDb.user.create).not.toHaveBeenCalled();
    });
  }

  it("always stores a normal sign-up as CUSTOMER", async () => {
    mockDb.user.findUnique.mockResolvedValue(null);
    mockDb.user.create.mockResolvedValue({ id: "n", email: "n@x.com", name: "N", role: Role.CUSTOMER });
    await signUpAction({ email: "n@x.com", password: "SpongeB0b!", name: "New" });
    expect(mockDb.user.create.mock.calls[0][0].data.role).toBe(Role.CUSTOMER);
  });

  it("does not leak internal error text", async () => {
    mockDb.user.findUnique.mockRejectedValue(new Error('relation "User" does not exist at db.internal:5432'));
    const res = await signUpAction({ email: "n@x.com", password: "SpongeB0b!", name: "New" });
    expect(res.error).not.toMatch(/relation|5432|db\.internal/);
  });

  it("rate-limits sign-ups from one IP", async () => {
    mockDb.user.findUnique.mockResolvedValue({ id: "exists" });
    const results = [];
    for (let i = 0; i < 7; i++) results.push(await signUpAction({ email: `a${i}@x.com`, password: "SpongeB0b!", name: "Spam" }));
    expect(results.at(-1)?.error).toMatch(/Too many/);
  });
});

describe("password policy", () => {
  it.each(["short1", "allletters", "12345678", "a".repeat(80) + "1"])("rejects %s", (p) => {
    expect(PasswordSchema.safeParse(p).success).toBe(false);
  });
  it("accepts a reasonable password", () => {
    expect(PasswordSchema.safeParse("SpongeB0b").success).toBe(true);
  });
  it("fingerprint changes when the password hash changes (old sessions end)", () => {
    expect(passwordFingerprint("$2b$12$a")).not.toBe(passwordFingerprint("$2b$12$b"));
  });
});

describe("rate limiter", () => {
  it("blocks after max hits within the window and frees up after it", () => {
    const limit = { max: 3, windowMs: 1000 };
    expect([1, 2, 3].map(() => hit("k", limit, 0))).toEqual([true, true, true]);
    expect(hit("k", limit, 10)).toBe(false);
    expect(hit("k", limit, 1001)).toBe(true);
  });
  it("clear() resets a key", () => {
    const limit = { max: 1, windowMs: 1000 };
    hit("c", limit, 0);
    clear("c");
    expect(hit("c", limit, 1)).toBe(true);
  });
  it("reads the first forwarded IP", () => {
    expect(ipFrom(new Headers({ "x-forwarded-for": "1.2.3.4, 10.0.0.1" }))).toBe("1.2.3.4");
    expect(ipFrom(new Headers({ "x-real-ip": "5.6.7.8", "x-forwarded-for": "1.2.3.4" }))).toBe("5.6.7.8");
  });
});

describe("order numbers are not guessable", () => {
  it("carry 40 random bits and never repeat", () => {
    const set = new Set(Array.from({ length: 2000 }, () => newOrderNumber()));
    expect(set.size).toBe(2000);
    expect(newOrderNumber()).toMatch(/^DF-\d+-[0-9A-F]{10}$/);
    expect(newOrderNumber("DF-SUB")).toMatch(/^DF-SUB-\d+-[0-9A-F]{10}$/);
  });
});

describe("Paystack webhook signature", () => {
  it("rejects malformed and wrong-length signatures without throwing", () => {
    process.env.PAYSTACK_SECRET_KEY = "sk_test_x";
    const body = '{"event":"charge.success"}';
    const good = createHmac("sha512", "sk_test_x").update(body).digest("hex");
    expect(verifyPaystackSignature(body, good)).toBe(true);
    expect(verifyPaystackSignature(body, good.slice(0, -2))).toBe(false);
    expect(verifyPaystackSignature(body, "zz".repeat(64))).toBe(false);
    expect(verifyPaystackSignature(body, "")).toBe(false);
    expect(verifyPaystackSignature(body + " ", good)).toBe(false);
  });
});
