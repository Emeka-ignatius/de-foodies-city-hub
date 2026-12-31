import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockDb } = vi.hoisted(() => ({ mockDb: { instantOrder: { findMany: vi.fn() } } }));
vi.mock("../../lib/db", () => ({ db: mockDb }));

import { bigSpenderCutoff, buildCustomers, filterSegment, parseSegment, segmentCounts, type OrderFact } from "../../lib/win-back";
import { listWinBackCustomers } from "../../lib/win-back-service";
import { stillWantItMessage, winBackMessage } from "../../lib/whatsapp";
import { PREP_RANGE } from "../../lib/prep-time";

const NOW = new Date("2026-12-30T12:00:00Z");
const daysAgo = (d: number) => new Date(NOW.getTime() - d * 86_400_000);
const fact = (o: Partial<OrderFact>): OrderFact => ({
  userId: null,
  orderConsent: true,
  userConsent: false,
  name: "Ada Obi",
  phone: "08031234567",
  email: null,
  total: 5000,
  at: daysAgo(5),
  items: [{ name: "Jollof Rice", quantity: 1 }],
  ...o,
});

describe("who may appear", () => {
  it("never lists a guest who did not tick the box", () => {
    expect(buildCustomers([fact({ orderConsent: false })], NOW)).toEqual([]);
  });
  it("uses a signed-in customer's own account setting, not the order's box", () => {
    expect(buildCustomers([fact({ userId: "u1", orderConsent: true, userConsent: false })], NOW)).toEqual([]);
    expect(buildCustomers([fact({ userId: "u1", orderConsent: false, userConsent: true })], NOW)).toHaveLength(1);
  });
  it("drops people with no phone or email", () => {
    expect(buildCustomers([fact({ phone: null, email: null })], NOW)).toEqual([]);
  });
  it("does not let a non-consenting order add to a consenting person's totals", () => {
    const [c] = buildCustomers([fact({ total: 1000 }), fact({ orderConsent: false, total: 9000 })], NOW);
    expect(c.paidOrders).toBe(1);
    expect(c.totalSpent).toBe(1000);
  });
});

describe("one person, one row", () => {
  it("merges an account and guest orders that share a phone written differently", () => {
    const list = buildCustomers(
      [
        fact({ userId: "u1", userConsent: true, phone: "+234 803 123 4567", email: "ada@x.com", at: daysAgo(40) }),
        fact({ phone: "2348031234567", at: daysAgo(3), items: [{ name: "Egusi", quantity: 2 }] }),
      ],
      NOW
    );
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ paidOrders: 2, totalSpent: 10000, daysSince: 3, phone: "2348031234567", email: "ada@x.com", lastDish: "Egusi" });
  });
  it("merges by email when the phones differ, and keeps different people apart", () => {
    const list = buildCustomers(
      [fact({ phone: "08031234567", email: "A@x.com" }), fact({ phone: "08099999999", email: "a@x.com" }), fact({ phone: "08111111111", name: "Bayo" })],
      NOW
    );
    expect(list).toHaveLength(2);
  });
  it("finds the favourite dish by quantity across orders", () => {
    const [c] = buildCustomers([fact({ items: [{ name: "Jollof", quantity: 1 }] }), fact({ items: [{ name: "Egusi", quantity: 2 }, { name: "Jollof", quantity: 2 }] })], NOW);
    expect(c.favouriteItem).toBe("Jollof");
  });
});

describe("segments", () => {
  const people = buildCustomers(
    [
      fact({ phone: "08011111111", at: daysAgo(2), total: 3000 }),
      fact({ phone: "08022222222", at: daysAgo(20), total: 4000 }),
      fact({ phone: "08022222222", at: daysAgo(22), total: 4000 }),
      fact({ phone: "08033333333", at: daysAgo(45), total: 50000 }),
      fact({ phone: "08044444444", at: daysAgo(14), total: 2000 }),
      fact({ phone: "08055555555", at: daysAgo(1), total: 1000 }),
    ],
    NOW
  );
  const phones = (s: Parameters<typeof filterSegment>[1]) => filterSegment(people, s).map((c) => c.phone).sort();
  it("splits by days since the last order", () => {
    expect(phones("lapsed14")).toEqual(["2348022222222", "2348033333333", "2348044444444"]);
    expect(phones("lapsed30")).toEqual(["2348033333333"]);
  });
  it("finds one-time buyers", () => {
    expect(phones("oneTime")).toHaveLength(4);
    expect(phones("oneTime")).not.toContain("2348022222222");
  });
  it("big spenders are the top fifth by spend", () => {
    expect(bigSpenderCutoff(people)).toBe(50000);
    expect(phones("bigSpenders")).toEqual(["2348033333333"]);
  });
  it("counts each chip and falls back to everyone for an unknown segment", () => {
    expect(segmentCounts(people).all).toBe(5);
    expect(parseSegment("nonsense")).toBe("all");
  });
});

describe("the database query", () => {
  beforeEach(() => vi.clearAllMocks());
  it("only asks for paid orders from consenting people, and builds the list", async () => {
    mockDb.instantOrder.findMany.mockResolvedValue([
      {
        userId: null, marketingConsent: true, guestName: "Ada Obi", guestPhone: "08031234567", guestEmail: null,
        totalAmount: "4000", fulfillmentType: "PICKUP", deliveryFee: null, packFee: null, discount: null,
        createdAt: daysAgo(10), user: null, items: [{ itemNameSnapshot: "Jollof Rice", quantity: 2 }],
      },
    ]);
    const list = await listWinBackCustomers(NOW);
    const where = mockDb.instantOrder.findMany.mock.calls[0][0].where;
    expect(where.paymentStatus).toBe("PAID");
    expect(where.OR).toEqual([{ userId: null, marketingConsent: true }, { user: { is: { marketingConsent: true } } }]);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ name: "Ada Obi", paidOrders: 1, daysSince: 10, favouriteItem: "Jollof Rice" });
  });
  it("still drops a row that slips through without consent", async () => {
    mockDb.instantOrder.findMany.mockResolvedValue([
      {
        userId: null, marketingConsent: false, guestName: "Nope", guestPhone: "08031234567", guestEmail: null,
        totalAmount: "4000", fulfillmentType: "PICKUP", deliveryFee: null, packFee: null, discount: null,
        createdAt: daysAgo(10), user: null, items: [],
      },
    ]);
    expect(await listWinBackCustomers(NOW)).toEqual([]);
  });
});

describe("messages", () => {
  it("still-want-it names the dish, the total and asks for a YES", () => {
    const m = stillWantItMessage({ name: "Ada Obi", items: [{ quantity: 2, name: "Jollof Rice" }], total: 5000 });
    expect(m).toContain("Hi Ada!");
    expect(m).toContain("2× Jollof Rice");
    expect(m).toContain("₦5,000");
    expect(m).toContain("YES");
    expect(m).toContain(PREP_RANGE);
  });
  it("still-want-it copes with no items", () => {
    expect(stillWantItMessage({ name: "", total: null })).toContain("Hi there!");
  });
  it("win-back mentions the last dish and the prep promise, and never a discount", () => {
    const m = winBackMessage({ name: "Ada Obi", lastDish: "Egusi", siteUrl: "https://example.com" });
    expect(m).toContain("Egusi");
    expect(m).toContain(PREP_RANGE);
    expect(m).toContain("https://example.com");
    expect(m).not.toMatch(/₦|%|discount|off/i);
    expect(winBackMessage({ name: "Ada" })).not.toContain("null");
  });
});
