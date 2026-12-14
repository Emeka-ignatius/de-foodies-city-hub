import { describe, it, expect, vi, beforeEach } from "vitest";
import { createInstantOrderAction } from "../../actions/orders";
import { resolveOrderContact } from "../../lib/order-contact";
import { validateCustomer } from "../../lib/checkout-validation";
import { guestTrackingToken, verifyGuestTrackingToken, trackingPath } from "../../lib/guest-access";
import { cartTotals } from "../../lib/cart-totals";
import { computePayable } from "../../lib/pricing";
import { resetRateLimits } from "../../lib/rate-limit";
import { FulfillmentType } from "@prisma/client";

const { mockEnabledTypes } = vi.hoisted(() => ({ mockEnabledTypes: vi.fn() }));
vi.mock("../../lib/features", () => ({ getEnabledFulfillmentTypes: mockEnabledTypes }));

vi.mock("../../lib/db", () => ({
  db: { $transaction: vi.fn(async (cb) => cb(mockTx)) },
}));

const mockTx = {
  branch: { findUnique: vi.fn(), findFirst: vi.fn() },
  menuItem: { findMany: vi.fn() },
  branchMenuItem: { findMany: vi.fn() },
  instantOrder: { create: vi.fn(), findFirst: vi.fn() },
  instantOrderItem: { create: vi.fn() },
  user: { updateMany: vi.fn() },
};

const items = [{ menuItemId: "item-1", quantity: 1, selectedModifiers: [] }];
const baseOrder = { branchId: "branch-1", fulfillmentType: FulfillmentType.PICKUP, items };

function primeMenu() {
  mockTx.branch.findUnique.mockResolvedValue({ id: "branch-1", isActive: true });
  mockTx.menuItem.findMany.mockResolvedValue([{ id: "item-1", title: "Jollof", basePrice: "4000.00", isAvailable: true }]);
  mockTx.branchMenuItem.findMany.mockResolvedValue([]);
  mockTx.instantOrder.create.mockResolvedValue({ id: "o1", orderNumber: "DF-1700000000000-ABCDEF0123", status: "AWAITING_PAYMENT", paymentStatus: "PENDING" });
  mockTx.instantOrderItem.create.mockResolvedValue({});
}

describe("guest checkout: who the order is for", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetRateLimits();
    mockEnabledTypes.mockResolvedValue(["DELIVERY", "PICKUP", "DINE_IN"]);
    primeMenu();
  });

  it("refuses a guest order with no details, naming what is missing, and creates nothing", async () => {
    const res = await createInstantOrderAction(baseOrder);
    expect(res).toMatchObject({ ok: false, code: "INVALID_ORDER" });
    if (!res.ok) expect(res.message).toMatch(/name, phone number and email/);
    expect(mockTx.instantOrder.create).not.toHaveBeenCalled();
  });

  it("refuses a guest with a bad phone number or no email", async () => {
    expect(await createInstantOrderAction({ ...baseOrder, guestName: "Ada", guestEmail: "ada@example.com", guestPhone: "12345" })).toMatchObject({ ok: false, code: "INVALID_ORDER" });
    expect(await createInstantOrderAction({ ...baseOrder, guestName: "Ada", guestPhone: "08031234567" })).toMatchObject({ ok: false, code: "INVALID_ORDER" });
    expect(mockTx.instantOrder.create).not.toHaveBeenCalled();
  });

  it("saves name, phone, email and the consent on the order, so the team can follow up", async () => {
    const res = await createInstantOrderAction({
      ...baseOrder,
      guestName: "  Ada Obi ",
      guestEmail: "Ada@Example.com",
      guestPhone: "0803 123 4567",
      marketingConsent: true,
    });
    expect(res.ok).toBe(true);
    expect(mockTx.instantOrder.create.mock.calls[0][0].data).toMatchObject({
      userId: undefined,
      guestName: "Ada Obi",
      guestEmail: "ada@example.com",
      guestPhone: "2348031234567",
      marketingConsent: true,
    });
  });

  it("marketing consent is off unless the customer ticked it", async () => {
    await createInstantOrderAction({ ...baseOrder, guestName: "Ada", guestEmail: "ada@example.com", guestPhone: "08031234567" });
    expect(mockTx.instantOrder.create.mock.calls[0][0].data.marketingConsent).toBe(false);
  });

  it("hands a guest a signed link to follow their order, and the proof to save their details", async () => {
    const res = await createInstantOrderAction({ ...baseOrder, guestName: "Ada", guestEmail: "ada@example.com", guestPhone: "08031234567" });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.isGuest).toBe(true);
      expect(res.guestToken).toBe(guestTrackingToken(res.orderNumber));
      expect(res.trackPath).toBe(`/orders?o=${res.orderNumber}&t=${res.guestToken}`);
    }
  });

  it("stops one email address from starting unlimited orders", async () => {
    const order = { ...baseOrder, guestName: "Ada", guestEmail: "spam@example.com", guestPhone: "08031234567" };
    for (let i = 0; i < 12; i++) expect((await createInstantOrderAction(order)).ok).toBe(true);
    expect(await createInstantOrderAction(order)).toMatchObject({ ok: false, code: "RATE_LIMITED" });
  });

  it("does not let the browser set the order's owner or smuggle other fields in", async () => {
    await createInstantOrderAction({ ...baseOrder, guestName: "Ada", guestEmail: "ada@example.com", guestPhone: "08031234567", userId: "someone-elses-id" });
    expect(mockTx.instantOrder.create.mock.calls[0][0].data.userId).toBeUndefined();
  });
});

describe("resolveOrderContact", () => {
  it("a signed-in customer's email comes from the account, whatever the browser sent", () => {
    const r = resolveOrderContact({ email: "attacker@example.com", phone: "08031234567" }, { name: "Ada", email: "Ada@Example.com", phone: null }, { delivery: true });
    expect(r).toEqual({ ok: true, name: "Ada", email: "ada@example.com", phone: "2348031234567" });
  });

  it("falls back to the phone on the account, and asks for one only when delivering", () => {
    const account = { name: "Ada", email: "ada@example.com", phone: "08031234567" };
    expect(resolveOrderContact({}, account, { delivery: true })).toMatchObject({ ok: true, phone: "2348031234567" });
    expect(resolveOrderContact({}, { ...account, phone: null }, { delivery: false })).toMatchObject({ ok: true, phone: null });
    expect(resolveOrderContact({}, { ...account, phone: null }, { delivery: true })).toMatchObject({ ok: false });
  });

  it("a guest needs all three, and the message lists exactly the missing ones", () => {
    expect(resolveOrderContact({ name: "Ada", phone: "08031234567" }, null, { delivery: false })).toEqual({ ok: false, message: "Please add your email so we can reach you about your order." });
    expect(resolveOrderContact({}, null, { delivery: false })).toEqual({ ok: false, message: "Please add your name, phone number and email so we can reach you about your order." });
  });
});

describe("validateCustomer (the form, mirroring the server)", () => {
  it("a guest must fill in name, phone and email", () => {
    expect(Object.keys(validateCustomer({ name: "", phone: "", email: "" }, { signedIn: false, delivery: true }))).toEqual(["name", "phone", "email"]);
    expect(validateCustomer({ name: "Ada Obi", phone: "0803 123 4567", email: "ada@example.com" }, { signedIn: false, delivery: true })).toEqual({});
  });

  it("flags a phone or email that can't be real", () => {
    const e = validateCustomer({ name: "Ada Obi", phone: "123", email: "not-an-email" }, { signedIn: false, delivery: false });
    expect(e.phone).toMatch(/look right/);
    expect(e.email).toMatch(/look right/);
  });

  it("a signed-in customer only needs a phone for delivery", () => {
    expect(validateCustomer({ name: "", phone: "", email: "" }, { signedIn: true, delivery: false })).toEqual({});
    expect(Object.keys(validateCustomer({ name: "", phone: "", email: "" }, { signedIn: true, delivery: true }))).toEqual(["phone"]);
  });
});

describe("guest order links", () => {
  it("opens only the order it was made for", () => {
    const t = guestTrackingToken("DF-1");
    expect(verifyGuestTrackingToken("DF-1", t)).toBe(true);
    expect(verifyGuestTrackingToken("DF-2", t)).toBe(false);
  });

  it("rejects missing, short, long and altered tokens", () => {
    const t = guestTrackingToken("DF-1");
    for (const bad of [undefined, null, "", "abc", t + "x", t.slice(0, 31) + (t.endsWith("a") ? "b" : "a")]) {
      expect(verifyGuestTrackingToken("DF-1", bad as string)).toBe(false);
    }
  });

  it("an account holder's link carries no token; a guest's does", () => {
    expect(trackingPath("DF-1", { guest: false })).toBe("/orders?o=DF-1");
    expect(trackingPath("DF-1", { guest: true })).toBe(`/orders?o=DF-1&t=${guestTrackingToken("DF-1")}`);
  });
});

describe("cart totals (shown before checkout)", () => {
  it("matches what the server will charge, to the kobo", () => {
    const food = 6150;
    const lines = [{ pack: 400, quantity: 1 }, { pack: null, quantity: 2 }];
    const t = cartTotals(lines, food, 1800);
    const server = computePayable(food.toFixed(2), "DELIVERY", 1800, t.packs);
    expect(t.total).toBe(Number(server.total));
    expect(t.vat).toBe(Number(server.tax));
  });

  it("says the delivery is still to be priced until an address is searched", () => {
    const t = cartTotals([], 3000, null);
    expect(t.deliveryPending).toBe(true);
    expect(t.total).toBe(3000 + 225);
    expect(cartTotals([], 3000, 1500).deliveryPending).toBe(false);
  });

  it("pickup has no delivery fee and nothing to price", () => {
    const t = cartTotals([], 3000, 1500, "PICKUP");
    expect(t).toMatchObject({ delivery: 0, deliveryPending: false });
  });
});
