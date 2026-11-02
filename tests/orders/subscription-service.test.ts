import { describe, it, expect, vi, beforeEach } from "vitest";

const { tx, mockDb } = vi.hoisted(() => {
  const tx = {
    subscription: { deleteMany: vi.fn(), create: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
    subscriptionCycle: { updateMany: vi.fn(), update: vi.fn() },
  };
  const mockDb = {
    mealPlanTier: { findUnique: vi.fn() },
    mealPlanFrequency: { findUnique: vi.fn() },
    mealPlanSettings: { findUnique: vi.fn() },
    branch: { findFirst: vi.fn() },
    mealPrepMenuItem: { findMany: vi.fn() },
    subscriptionCycle: { findUnique: vi.fn() },
    subscription: { findUnique: vi.fn() },
    $transaction: vi.fn(async (cb: (t: typeof tx) => unknown) => cb(tx)),
  };
  return { tx, mockDb };
});
vi.mock("../../lib/db", () => ({ db: mockDb }));
vi.mock("../../lib/mail", () => ({ sendSubscriptionConfirmedEmail: vi.fn().mockResolvedValue(true) }));

import { activateFromPayment, createPendingSubscription } from "../../lib/subscription-service";

const base = {
  userId: "u1",
  tierId: "t1",
  frequencyId: "f1",
  deliveryAddress: "12 Allen Avenue, Ikeja",
  contactPhone: "08012345678",
};

function setup({ tierPublished = true, freqPublished = true } = {}) {
  mockDb.mealPlanTier.findUnique.mockResolvedValue({ id: "t1", mealsPerWeek: 4, pricePerMeal: 1000, isPublished: tierPublished });
  mockDb.mealPlanFrequency.findUnique.mockResolvedValue({ id: "f1", weeksCovered: 2, discountPercent: 10, isPublished: freqPublished });
  mockDb.mealPlanSettings.findUnique.mockResolvedValue({ deliveryFee: 500, deliveryWeekday: 0, changeCutoffHours: 48 });
  mockDb.branch.findFirst.mockResolvedValue({ id: "b1" });
}

describe("createPendingSubscription", () => {
  beforeEach(() => vi.clearAllMocks());

  it("rejects unpublished plans", async () => {
    setup({ tierPublished: false });
    await expect(createPendingSubscription({ ...base, items: [{ menuItemId: "m1", quantity: 8 }] })).rejects.toThrow("no longer available");
  });

  it("requires exactly the plan's meals per delivery (4/wk x 2 weeks = 8)", async () => {
    setup();
    await expect(createPendingSubscription({ ...base, items: [{ menuItemId: "m1", quantity: 5 }] })).rejects.toThrow("Choose exactly 8 meals");
  });

  it("rejects dishes the admin has not opened up for meal plans", async () => {
    setup();
    mockDb.mealPrepMenuItem.findMany.mockResolvedValue([]);
    await expect(createPendingSubscription({ ...base, items: [{ menuItemId: "m1", quantity: 8 }] })).rejects.toThrow("not available for meal plans");
  });

  it("prices on the server (8 x 1000, 10% off, + 500 delivery = 7700) and snapshots it", async () => {
    setup();
    mockDb.mealPrepMenuItem.findMany.mockResolvedValue([{ menuItemId: "m1" }, { menuItemId: "m2" }]);
    tx.subscription.create.mockResolvedValue({ id: "s1", cycles: [{ id: "c1" }] });

    const res = await createPendingSubscription({
      ...base,
      items: [{ menuItemId: "m1", quantity: 5 }, { menuItemId: "m2", quantity: 3 }],
    });

    expect(res).toMatchObject({ subscriptionId: "s1", cycleId: "c1", total: 7700, totalKobo: 770000 });
    const data = tx.subscription.create.mock.calls[0][0].data;
    expect(data.status).toBe("PENDING");
    expect(data.mealsPerDelivery).toBe(8);
    expect(data.cycles.create.amount).toBe(7700);
    expect(tx.subscription.deleteMany).toHaveBeenCalledWith({ where: { userId: "u1", status: "PENDING" } });
  });
});

describe("activateFromPayment", () => {
  beforeEach(() => vi.clearAllMocks());
  const cycle = { id: "c1", subscriptionId: "s1", amount: 7700 };

  it("rejects a wrong paid amount", async () => {
    mockDb.subscriptionCycle.findUnique.mockResolvedValue(cycle);
    await expect(activateFromPayment({ cycleId: "c1", reference: "r", paidKobo: 100 })).rejects.toThrow("Paid amount does not match");
    expect(mockDb.$transaction).not.toHaveBeenCalled();
  });

  it("activates a PENDING plan and saves a reusable card authorization", async () => {
    mockDb.subscriptionCycle.findUnique.mockResolvedValue({ ...cycle, status: "SCHEDULED", deliveryDate: new Date() });
    mockDb.subscription.findUnique.mockResolvedValue({ authEmail: "a@x.com", user: { email: "a@x.com" } });
    tx.subscriptionCycle.updateMany.mockResolvedValue({ count: 1 });
    const res = await activateFromPayment({
      cycleId: "c1",
      reference: "r",
      paidKobo: 770000,
      authorization: { authorization_code: "AUTH_x", reusable: true, channel: "card" },
      email: "a@x.com",
    });
    expect(res).toMatchObject({ processed: 1, savedCard: true });
    // Only a PENDING subscription may flip to ACTIVE
    expect(tx.subscription.updateMany.mock.calls[0][0]).toMatchObject({
      where: { id: "s1", status: "PENDING" },
      data: { status: "ACTIVE" },
    });
    expect(tx.subscription.update.mock.calls[0][0].data).toEqual({ paystackAuthCode: "AUTH_x" });
  });

  it("never overwrites the saved card with a non-card authorization", async () => {
    mockDb.subscriptionCycle.findUnique.mockResolvedValue({ ...cycle, status: "SCHEDULED", deliveryDate: new Date() });
    mockDb.subscription.findUnique.mockResolvedValue({ authEmail: null, user: { email: "a@x.com" } });
    tx.subscriptionCycle.updateMany.mockResolvedValue({ count: 1 });
    await activateFromPayment({ cycleId: "c1", reference: "r", paidKobo: 770000, authorization: { authorization_code: "AUTH_y", reusable: true, channel: "bank" } });
    expect(tx.subscription.update).not.toHaveBeenCalled();
  });

  it("flags money that arrives for an already-skipped delivery instead of losing track of it", async () => {
    mockDb.subscriptionCycle.findUnique.mockResolvedValue({ ...cycle, status: "SKIPPED", paymentReference: null });
    tx.subscriptionCycle.updateMany.mockResolvedValue({ count: 0 });
    const res = await activateFromPayment({ cycleId: "c1", reference: "LATE1", paidKobo: 770000 });
    expect(res.processed).toBe(0);
    expect(tx.subscriptionCycle.update.mock.calls[0][0].data).toMatchObject({ paymentReference: "LATE1" });
    expect(tx.subscriptionCycle.update.mock.calls[0][0].data.failureReason).toMatch(/^REVIEW:/);
  });

  it("does not re-flag a skipped delivery whose payment was already recorded", async () => {
    mockDb.subscriptionCycle.findUnique.mockResolvedValue({ ...cycle, status: "SKIPPED", paymentReference: "LATE1" });
    tx.subscriptionCycle.updateMany.mockResolvedValue({ count: 0 });
    await activateFromPayment({ cycleId: "c1", reference: "LATE1", paidKobo: 770000 });
    expect(tx.subscriptionCycle.update).not.toHaveBeenCalled();
  });

  it("is idempotent on replay", async () => {
    mockDb.subscriptionCycle.findUnique.mockResolvedValue(cycle);
    tx.subscriptionCycle.updateMany.mockResolvedValue({ count: 0 });
    const res = await activateFromPayment({ cycleId: "c1", reference: "r", paidKobo: 770000 });
    expect(res.processed).toBe(0);
    expect(tx.subscription.update).not.toHaveBeenCalled();
  });
});
