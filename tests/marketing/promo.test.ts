import { describe, it, expect, vi, beforeEach } from "vitest";
import { describeTerms, normalizeCode, promoDiscount } from "../../lib/promo-terms";
import { PromoInputSchema, ReferralSettingsSchema } from "../../lib/schemas/promo";
import { computePayable } from "../../lib/pricing";

const { mockDb } = vi.hoisted(() => ({
  mockDb: {
    promoCode: { findUnique: vi.fn(), updateMany: vi.fn(), create: vi.fn() },
    referralSettings: { findUnique: vi.fn() },
    instantOrder: { count: vi.fn(), updateMany: vi.fn(), findUnique: vi.fn() },
  },
}));
vi.mock("../../lib/db", () => ({ db: mockDb }));
import { claimPromo, previewPromo } from "../../lib/promo-service";
import { newReferralCode, rewardReferrer } from "../../lib/referral-service";

const percent = { discountType: "PERCENT" as const, value: 10, maxDiscount: null, minOrder: null };
const fixed = { discountType: "FIXED" as const, value: 500, maxDiscount: null, minOrder: null };

describe("discount maths", () => {
  it("percent, cap, fixed and minimum", () => {
    expect(promoDiscount(percent, 4555)).toBe(455); // whole naira, rounded down
    expect(promoDiscount({ ...percent, maxDiscount: 300 }, 5000)).toBe(300);
    expect(promoDiscount(fixed, 5000)).toBe(500);
    expect(promoDiscount({ ...fixed, minOrder: 3000 }, 2999)).toBe(0);
    expect(promoDiscount({ ...fixed, minOrder: 3000 }, 3000)).toBe(500);
  });

  it("never makes the food free, negative or NaN", () => {
    expect(promoDiscount({ ...fixed, value: 50000 }, 1000)).toBe(900);
    expect(promoDiscount(fixed, 0)).toBe(0);
    expect(promoDiscount(fixed, NaN)).toBe(0);
  });

  it("comes off the food before VAT, and leaves packs and delivery alone", () => {
    expect(computePayable("10000", "DELIVERY", 2000, 400, 1000)).toMatchObject({ discount: "1000.00", tax: "675.00", total: "12075.00", totalKobo: 1_207_500 });
    expect(computePayable("10000", "DELIVERY", 2000, 400).total).toBe("13150.00"); // orders without a code are unchanged
    expect(computePayable("1000", "PICKUP", null, 0, 99999).total).toBe("0.00");
  });

  it("the checkout's arithmetic equals the server's, to the kobo", () => {
    for (const food of [3333, 4555, 12345, 999]) {
      const off = promoDiscount(percent, food);
      const browser = food - off + 400 + Math.round((food - off) * 0.075 * 100) / 100 + 1800;
      expect(browser).toBeCloseTo(Number(computePayable(String(food), "DELIVERY", 1800, 400, off).total), 2);
    }
  });
});

describe("codes and admin input", () => {
  it("reads codes however they're typed", () => {
    expect(normalizeCode(" jollof 10 ")).toBe("JOLLOF10");
    for (const bad of ["", "ab", "x".repeat(25), "DROP;TABLE", null, 7]) expect(normalizeCode(bad)).toBeNull();
    expect(describeTerms({ ...percent, maxDiscount: 2000, minOrder: 5000 })).toBe("10% off, up to ₦2,000, on food worth ₦5,000 or more");
  });

  const input = { code: "JOLLOF10", discountType: "PERCENT", value: 10, maxDiscount: null, minOrder: null, startsOn: null, endsOn: null, maxUses: null, perCustomer: 1, firstOrderOnly: false };
  it("refuses codes that would hurt", () => {
    expect(PromoInputSchema.safeParse(input).success).toBe(true);
    for (const bad of [{ value: 100 }, { value: 0 }, { value: -5 }, { value: NaN }, { value: 1.5 }, { startsOn: "2026-12-20", endsOn: "2026-12-19" }, { endsOn: "2026-13-45" }, { code: "a b" }]) {
      expect(PromoInputSchema.safeParse({ ...input, ...bad }).success, JSON.stringify(bad)).toBe(false);
    }
  });

  it("referral amounts must be smaller than the minimum order", () => {
    const s = { enabled: true, friendAmount: 500, rewardAmount: 500, minOrder: 3000, rewardDays: 60 };
    expect(ReferralSettingsSchema.safeParse(s).success).toBe(true);
    expect(ReferralSettingsSchema.safeParse({ ...s, rewardAmount: 3000 }).success).toBe(false);
  });

  it("referral codes are the first name plus letters nobody mixes up", () => {
    expect(newReferralCode("Adé Obi")).toMatch(/^ADE[A-HJKMNP-Z2-9]{4}$/);
    expect(newReferralCode(null)).toMatch(/^FOODIE.{4}$/);
  });
});

describe("who may use a code", () => {
  const row = { id: "p1", code: "TEST", kind: "PROMO", isActive: true, startsAt: null, endsAt: null, discountType: "FIXED", value: "500", maxDiscount: null, minOrder: null, maxUses: null, perCustomer: 1, firstOrderOnly: false, ownerEmail: null };
  const ada = { email: "Ada@example.com", phone: "2348031234567" };

  beforeEach(() => {
    vi.resetAllMocks();
    mockDb.promoCode.findUnique.mockResolvedValue(row);
    mockDb.instantOrder.count.mockResolvedValue(0);
  });

  it("unknown, paused and upcoming codes all give the same answer", async () => {
    const answers: string[] = [];
    for (const r of [null, { ...row, isActive: false }, { ...row, startsAt: new Date(Date.now() + 1e6) }]) {
      mockDb.promoCode.findUnique.mockResolvedValue(r);
      await previewPromo("TEST", ada).catch((e) => answers.push(e.message));
    }
    expect(answers).toHaveLength(3);
    expect(new Set(answers).size).toBe(1);
  });

  it("counts earlier orders by account, email or phone", async () => {
    mockDb.instantOrder.count.mockResolvedValue(1);
    await expect(previewPromo("TEST", ada)).rejects.toThrow(/already used/);
    const where = JSON.stringify(mockDb.instantOrder.count.mock.calls[0][0]);
    expect(where).toContain("ada@example.com");
    expect(where).toContain("2348031234567");
  });

  it("locks the code before checking it, so the last use can't go twice", async () => {
    await claimPromo(mockDb as never, { code: "test", food: 5000, customer: ada });
    expect(mockDb.promoCode.updateMany.mock.invocationCallOrder[0]).toBeLessThan(mockDb.promoCode.findUnique.mock.invocationCallOrder[0]);
  });

  it("referral codes are refused while the offer is off, and for their owner", async () => {
    mockDb.promoCode.findUnique.mockResolvedValue({ ...row, kind: "REFERRAL", ownerEmail: "ada@example.com" });
    mockDb.referralSettings.findUnique.mockResolvedValue(null);
    await expect(previewPromo("TEST", { email: "b@x.com" })).rejects.toThrow(/aren't running/);
    mockDb.referralSettings.findUnique.mockResolvedValue({ enabled: true, friendAmount: 700, rewardAmount: 500, minOrder: 3000, rewardDays: 60 });
    await expect(previewPromo("TEST", ada)).rejects.toThrow(/your own/);
    expect(await previewPromo("TEST", { email: "b@x.com" })).toMatchObject({ value: 700, minOrder: 3000 }); // follows the settings, not the row
  });

  it("an ordinary promo code earns nobody a reward", async () => {
    mockDb.instantOrder.findUnique.mockResolvedValue({ id: "o1", paymentStatus: "PAID", promo: { kind: "PROMO", ownerEmail: null } });
    expect(await rewardReferrer("o1")).toBe(false);
    expect(mockDb.promoCode.create).not.toHaveBeenCalled();
  });
});
