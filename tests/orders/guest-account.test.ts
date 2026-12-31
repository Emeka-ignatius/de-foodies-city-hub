import { describe, it, expect, vi, beforeEach } from "vitest";

const { db } = vi.hoisted(() => ({
  db: {
    instantOrder: { count: vi.fn(), updateMany: vi.fn(), findUnique: vi.fn() },
    user: { updateMany: vi.fn(), findUnique: vi.fn(), create: vi.fn() },
  },
}));
vi.mock("../../lib/db", () => ({ db }));

import { linkGuestOrders, createAccountFromGuestOrder } from "../../lib/guest-account";
import { guestTrackingToken, verifyGuestTrackingToken } from "../../lib/guest-access";
import { getTrackingSnapshot } from "../../lib/order-service";

beforeEach(() => vi.clearAllMocks());

describe("linking a guest's earlier orders to their new account", () => {
  it("matches on email only (case-insensitive), never on phone number", async () => {
    db.instantOrder.count.mockResolvedValue(0);
    db.instantOrder.updateMany.mockResolvedValue({ count: 2 });
    const r = await linkGuestOrders({ id: "u1", email: "Ada@Example.com" });
    expect(r.linked).toBe(2);
    const where = db.instantOrder.updateMany.mock.calls[0][0].where;
    expect(where).toEqual({ userId: null, guestEmail: { equals: "ada@example.com", mode: "insensitive" } });
    expect(JSON.stringify(where)).not.toMatch(/phone/i);
    // only guest orders are touched: an order that already belongs to an account is never moved
    expect(where.userId).toBeNull();
  });

  it("carries the deals opt-in over only if it was given on one of those orders", async () => {
    db.instantOrder.updateMany.mockResolvedValue({ count: 1 });
    db.instantOrder.count.mockResolvedValue(1);
    expect(await linkGuestOrders({ id: "u1", email: "ada@example.com" })).toEqual({ linked: 1, consent: true });
    expect(db.user.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ marketingConsent: true }) }));

    vi.clearAllMocks();
    db.instantOrder.updateMany.mockResolvedValue({ count: 1 });
    db.instantOrder.count.mockResolvedValue(0);
    expect(await linkGuestOrders({ id: "u1", email: "ada@example.com" })).toEqual({ linked: 1, consent: false });
    expect(db.user.updateMany).not.toHaveBeenCalled();
  });

  it("does nothing for the made-up addresses we give pre-orders without an email", async () => {
    expect(await linkGuestOrders({ id: "u1", email: "2348031234567@preorder.defoodiescityhub.com" })).toEqual({ linked: 0, consent: false });
    expect(db.instantOrder.updateMany).not.toHaveBeenCalled();
  });
});

describe("'Save my details for next time'", () => {
  const paid = { userId: null, paymentStatus: "PAID", guestName: "Ada Obi", guestEmail: "Ada@Example.com", guestPhone: "2348031234567", marketingConsent: true };
  const good = { orderNumber: "DF-1", token: guestTrackingToken("DF-1"), passwordHash: "hash" };

  it("makes a CUSTOMER account from the order's own details and links only the order they hold the token for", async () => {
    db.instantOrder.findUnique.mockResolvedValue(paid);
    db.user.findUnique.mockResolvedValue(null);
    db.user.create.mockResolvedValue({ id: "u1", email: "ada@example.com", name: "Ada Obi" });
    db.instantOrder.count.mockResolvedValue(1);
    db.instantOrder.updateMany.mockResolvedValue({ count: 1 });
    await createAccountFromGuestOrder(good);
    expect(db.user.create.mock.calls[0][0].data).toMatchObject({
      email: "ada@example.com",
      name: "Ada Obi",
      phone: "2348031234567",
      role: "CUSTOMER",
      marketingConsent: true,
    });
    // exactly one update: that order, by number, and only while it is still a guest order
    expect(db.instantOrder.updateMany).toHaveBeenCalledTimes(1);
    expect(db.instantOrder.updateMany).toHaveBeenCalledWith({ where: { orderNumber: "DF-1", userId: null }, data: { userId: "u1" } });
    // not a by-email sweep, and the account is not marked verified
    expect(JSON.stringify(db.instantOrder.updateMany.mock.calls[0][0])).not.toMatch(/guestEmail/);
    expect(db.user.create.mock.calls[0][0].data).not.toHaveProperty("emailVerifiedAt");
  });

  it("refuses without the order's signed token", async () => {
    await expect(createAccountFromGuestOrder({ ...good, token: guestTrackingToken("DF-2") })).rejects.toThrow(/confirm this order/);
    expect(db.user.create).not.toHaveBeenCalled();
  });

  it("refuses an unpaid order, an order that already has an account, and an email that already has one", async () => {
    db.instantOrder.findUnique.mockResolvedValue({ ...paid, paymentStatus: "PENDING" });
    await expect(createAccountFromGuestOrder(good)).rejects.toThrow();
    db.instantOrder.findUnique.mockResolvedValue({ ...paid, userId: "u9" });
    await expect(createAccountFromGuestOrder(good)).rejects.toThrow();
    db.instantOrder.findUnique.mockResolvedValue(paid);
    db.user.findUnique.mockResolvedValue({ id: "existing" });
    await expect(createAccountFromGuestOrder(good)).rejects.toThrow(/already an account/);
    expect(db.user.create).not.toHaveBeenCalled();
  });
});

describe("following an order without an account", () => {
  const order = { id: "o1", userId: null, courierReference: null };

  it("a guest's signed link opens that one order, and nothing else", async () => {
    db.instantOrder.findUnique.mockResolvedValue(order);
    // wrong token: refused before the full order is even loaded
    expect(await getTrackingSnapshot("DF-1", null, "x".repeat(32))).toBeNull();
    expect(await getTrackingSnapshot("DF-1", null, undefined)).toBeNull();
    expect(db.instantOrder.findUnique).toHaveBeenCalledTimes(2);
    expect(verifyGuestTrackingToken("DF-1", guestTrackingToken("DF-1"))).toBe(true);
  });

  it("another signed-in customer can't read someone else's order without the link", async () => {
    db.instantOrder.findUnique.mockResolvedValue({ ...order, userId: "owner" });
    expect(await getTrackingSnapshot("DF-1", { id: "stranger", role: "CUSTOMER" }, null)).toBeNull();
  });
});
