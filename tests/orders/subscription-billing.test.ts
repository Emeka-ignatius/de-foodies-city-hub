import { describe, it, expect, vi, beforeEach } from "vitest";

const { tx, mockDb, mockCharge, mockVerify, mockEmail, mockAnnounce } = vi.hoisted(() => {
  const tx = {
    instantOrder: { create: vi.fn() },
    instantOrderItem: { create: vi.fn() },
    orderStatusHistory: { create: vi.fn() },
    subscriptionCycle: { updateMany: vi.fn() },
  };
  const mockDb = {
    mealPlanSettings: { findUnique: vi.fn() },
    subscriptionCycle: { findMany: vi.fn(), findFirst: vi.fn(), create: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
    subscription: { findMany: vi.fn(), update: vi.fn() },
    $transaction: vi.fn(async (cb: (t: typeof tx) => unknown) => cb(tx)),
  };
  return { tx, mockDb, mockCharge: vi.fn(), mockVerify: vi.fn(), mockEmail: vi.fn(), mockAnnounce: vi.fn() };
});
vi.mock("../../lib/db", () => ({ db: mockDb }));
vi.mock("../../lib/paystack-server", () => ({
  chargeAuthorization: (...a: unknown[]) => mockCharge(...a),
  verifyTransaction: (...a: unknown[]) => mockVerify(...a),
}));
vi.mock("../../lib/mail", () => ({ sendSubscriptionChargeFailedEmail: (...a: unknown[]) => mockEmail(...a) }));
vi.mock("../../lib/order-service", () => ({ announceOrder: (...a: unknown[]) => mockAnnounce(...a) }));

import { runSubscriptionBilling } from "../../lib/subscription-billing";

const NOW = new Date(2026, 10, 6, 6, 0); // Fri 6 Nov 06:00
const sunday = new Date(2026, 10, 8); // delivery Sun 8 Nov (less than 48h away)

const baseSub = {
  id: "s1",
  userId: "u1",
  branchId: "b1",
  authEmail: "a@x.com",
  paystackAuthCode: "AUTH_1",
  contactPhone: "0801",
  deliveryAddress: "12 Allen Ave",
  mealPriceSnapshot: 1000,
  discountPercentSnapshot: 10,
  deliveryFeeSnapshot: 500,
  mealsPerDelivery: 7,
  weeksCoveredSnapshot: 1,
  nextDeliveryDate: sunday,
  user: { name: "Ada", email: "a@x.com" },
  items: [{ menuItemId: "m1", quantity: 7, menuItem: { title: "Jollof" } }],
};

const cycle = (over = {}) => ({
  id: "c1",
  subscriptionId: "s1",
  amount: 6800,
  status: "SCHEDULED",
  attempts: 0,
  orderId: null,
  paymentReference: null,
  deliveryDate: sunday,
  subscription: baseSub,
  ...over,
});

function empty() {
  mockDb.subscriptionCycle.findMany.mockResolvedValue([]);
  mockDb.subscription.findMany.mockResolvedValue([]);
  mockDb.subscriptionCycle.updateMany.mockResolvedValue({ count: 0 });
}

describe("runSubscriptionBilling", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mockDb.$transaction.mockImplementation(async (cb: (t: typeof tx) => unknown) => cb(tx));
    mockDb.mealPlanSettings.findUnique.mockResolvedValue({ changeCutoffHours: 48 });
    empty();
  });

  it("does nothing when nothing is due", async () => {
    const s = await runSubscriptionBilling(NOW);
    expect(s).toMatchObject({ ordersCreated: 0, charged: 0, failed: 0, cyclesCreated: 0 });
    expect(mockCharge).not.toHaveBeenCalled();
  });

  it("charges the saved card at the cutoff with the cycle amount in kobo, then marks it CHARGED", async () => {
    mockDb.subscriptionCycle.findMany
      .mockResolvedValueOnce([]) // paid cycles due for an order
      .mockResolvedValueOnce([cycle()]); // cycles due for charging
    mockDb.subscriptionCycle.updateMany
      .mockResolvedValueOnce({ count: 0 }) // expire pass
      .mockResolvedValueOnce({ count: 1 }) // claim attempt
      .mockResolvedValueOnce({ count: 1 }); // mark charged
    mockCharge.mockResolvedValue({ outcome: "success", reference: "SUBCHG-c1-1", message: "Approved" });

    const s = await runSubscriptionBilling(NOW);

    expect(s.charged).toBe(1);
    expect(mockCharge).toHaveBeenCalledWith(
      expect.objectContaining({ authorizationCode: "AUTH_1", amountKobo: 680000, reference: "SUBCHG-c1-1" })
    );
    const markCall = mockDb.subscriptionCycle.updateMany.mock.calls[2][0];
    expect(markCall.data).toMatchObject({ status: "CHARGED", paymentReference: "SUBCHG-c1-1" });
  });

  it("never charges twice when another run already claimed the attempt", async () => {
    mockDb.subscriptionCycle.findMany.mockResolvedValueOnce([]).mockResolvedValueOnce([cycle()]);
    mockDb.subscriptionCycle.updateMany
      .mockResolvedValueOnce({ count: 0 }) // expire
      .mockResolvedValueOnce({ count: 0 }); // claim lost
    await runSubscriptionBilling(NOW);
    expect(mockCharge).not.toHaveBeenCalled();
  });

  it("marks a declined charge FAILED and emails the customer on the first failure", async () => {
    mockDb.subscriptionCycle.findMany.mockResolvedValueOnce([]).mockResolvedValueOnce([cycle()]);
    mockDb.subscriptionCycle.updateMany.mockResolvedValueOnce({ count: 0 }).mockResolvedValueOnce({ count: 1 });
    mockCharge.mockResolvedValue({ outcome: "failed", reference: "r", message: "Insufficient funds" });

    const s = await runSubscriptionBilling(NOW);

    expect(s.failed).toBe(1);
    expect(mockDb.subscriptionCycle.update).toHaveBeenCalledWith({
      where: { id: "c1" },
      data: { status: "FAILED", failureReason: "Insufficient funds" },
    });
    expect(mockEmail).toHaveBeenCalledWith("a@x.com", sunday, false);
  });

  it("stays quiet on a middle retry (no email on attempt 2 of 3)", async () => {
    mockDb.subscriptionCycle.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([cycle({ attempts: 1, status: "FAILED" })]);
    mockDb.subscriptionCycle.updateMany.mockResolvedValueOnce({ count: 0 }).mockResolvedValueOnce({ count: 1 });
    mockVerify.mockResolvedValue("failed"); // previous attempt definitely did not take money
    mockCharge.mockResolvedValue({ outcome: "failed", reference: "r", message: "declined" });
    await runSubscriptionBilling(NOW);
    expect(mockEmail).not.toHaveBeenCalled();
  });

  it("fails immediately (no charge attempt) when there is no saved card", async () => {
    const noCard = cycle({ subscription: { ...baseSub, paystackAuthCode: null } });
    mockDb.subscriptionCycle.findMany.mockResolvedValueOnce([]).mockResolvedValueOnce([noCard]);
    mockDb.subscriptionCycle.updateMany.mockResolvedValueOnce({ count: 0 }).mockResolvedValueOnce({ count: 1 });
    const s = await runSubscriptionBilling(NOW);
    expect(s.failed).toBe(1);
    expect(mockCharge).not.toHaveBeenCalled();
    expect(mockEmail).toHaveBeenCalledWith("a@x.com", sunday, true);
  });

  it("turns a paid cycle into a kitchen order priced from the subscription snapshot", async () => {
    const paid = cycle({ status: "CHARGED", paymentReference: "SUBCHG-c1-1" });
    mockDb.subscriptionCycle.findMany.mockResolvedValueOnce([paid]).mockResolvedValueOnce([]);
    tx.instantOrder.create.mockResolvedValue({ id: "o1" });
    tx.subscriptionCycle.updateMany.mockResolvedValue({ count: 1 });

    const s = await runSubscriptionBilling(NOW);

    expect(s.ordersCreated).toBe(1);
    const order = tx.instantOrder.create.mock.calls[0][0].data;
    expect(order).toMatchObject({
      fulfillmentType: "DELIVERY",
      paymentStatus: "PAID",
      status: "CONFIRMED",
      subscriptionCycleId: "c1",
      totalAmount: 6800,
      deliveryAddress: "12 Allen Ave",
    });
    // 1000 less 10% = 900 per meal
    expect(tx.instantOrderItem.create.mock.calls[0][0].data).toMatchObject({
      unitPriceSnapshot: 900,
      quantity: 7,
      itemNameSnapshot: "Jollof",
    });
    expect(mockAnnounce).toHaveBeenCalled();
  });

  it("reports an error and announces nothing when a parallel run already linked an order", async () => {
    mockDb.subscriptionCycle.findMany.mockResolvedValueOnce([cycle({ status: "CHARGED" })]).mockResolvedValueOnce([]);
    tx.instantOrder.create.mockResolvedValue({ id: "o1" });
    tx.subscriptionCycle.updateMany.mockResolvedValue({ count: 0 });
    const s = await runSubscriptionBilling(NOW);
    expect(s.ordersCreated).toBe(0);
    expect(s.errors[0]).toContain("already has an order");
    expect(mockAnnounce).not.toHaveBeenCalled();
  });

  it("schedules the next delivery, stepping past one that already has an order", async () => {
    mockDb.subscription.findMany.mockResolvedValue([baseSub]);
    mockDb.subscriptionCycle.findFirst
      .mockResolvedValueOnce({ id: "c1", orderId: "o1", status: "CHARGED", attempts: 0 }) // 8 Nov done
      .mockResolvedValueOnce(null); // 15 Nov missing
    const s = await runSubscriptionBilling(NOW);
    expect(s.cyclesCreated).toBe(1);
    expect(mockDb.subscription.update.mock.calls[0][0].data.nextDeliveryDate.getDate()).toBe(15);
    expect(mockDb.subscriptionCycle.create.mock.calls[0][0].data).toMatchObject({ status: "SCHEDULED", amount: 6800 });
  });
});

describe("charge safety (never double-charge, never mislead)", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mockDb.$transaction.mockImplementation(async (cb: (t: typeof tx) => unknown) => cb(tx));
    mockDb.mealPlanSettings.findUnique.mockResolvedValue({ changeCutoffHours: 48 });
    empty();
  });

  const due = (over = {}) => {
    mockDb.subscriptionCycle.findMany.mockResolvedValueOnce([]).mockResolvedValueOnce([cycle(over)]);
  };

  it("an unclear result (timeout) is verified by reference; if it actually succeeded we mark it CHARGED, not failed", async () => {
    due();
    mockDb.subscriptionCycle.updateMany
      .mockResolvedValueOnce({ count: 0 }) // expire
      .mockResolvedValueOnce({ count: 1 }) // claim
      .mockResolvedValueOnce({ count: 1 }); // mark charged
    mockCharge.mockResolvedValue({ outcome: "unknown", reference: "SUBCHG-c1-1", message: "timeout" });
    mockVerify.mockResolvedValue("success");

    const s = await runSubscriptionBilling(NOW);

    expect(s.charged).toBe(1);
    expect(s.failed).toBe(0);
    expect(mockVerify).toHaveBeenCalledWith("SUBCHG-c1-1");
    expect(mockEmail).not.toHaveBeenCalled();
  });

  it("an unclear result that Paystack still can't confirm stays PENDING: no failure, no email, no retry charge", async () => {
    due();
    mockDb.subscriptionCycle.updateMany.mockResolvedValueOnce({ count: 0 }).mockResolvedValueOnce({ count: 1 });
    mockCharge.mockResolvedValue({ outcome: "unknown", reference: "SUBCHG-c1-1", message: "ongoing" });
    mockVerify.mockResolvedValue("pending");

    const s = await runSubscriptionBilling(NOW);

    expect(s.pending).toBe(1);
    expect(s.failed).toBe(0);
    expect(mockEmail).not.toHaveBeenCalled();
    expect(mockDb.subscriptionCycle.update).toHaveBeenCalledWith({
      where: { id: "c1" },
      data: { failureReason: "Awaiting payment confirmation from Paystack" },
    });
  });

  it("before retrying, a previous attempt that actually succeeded is recognised and NOT charged again", async () => {
    due({ attempts: 1 });
    mockDb.subscriptionCycle.updateMany.mockResolvedValueOnce({ count: 0 }).mockResolvedValueOnce({ count: 1 });
    mockVerify.mockResolvedValue("success"); // attempt 1 went through after all

    const s = await runSubscriptionBilling(NOW);

    expect(mockVerify).toHaveBeenCalledWith("SUBCHG-c1-1");
    expect(mockCharge).not.toHaveBeenCalled();
    expect(s.charged).toBe(1);
  });

  it("does not retry while the previous attempt is still processing", async () => {
    due({ attempts: 1 });
    mockVerify.mockResolvedValue("pending");
    const s = await runSubscriptionBilling(NOW);
    expect(mockCharge).not.toHaveBeenCalled();
    expect(s.pending).toBe(1);
  });

  it("does not retry when Paystack can't be reached to check the previous attempt", async () => {
    due({ attempts: 2 });
    mockVerify.mockResolvedValue("error");
    await runSubscriptionBilling(NOW);
    expect(mockCharge).not.toHaveBeenCalled();
  });

  it("retries with a NEW reference once the previous attempt is confirmed not charged", async () => {
    due({ attempts: 1, status: "FAILED" });
    mockDb.subscriptionCycle.updateMany
      .mockResolvedValueOnce({ count: 0 })
      .mockResolvedValueOnce({ count: 1 })
      .mockResolvedValueOnce({ count: 1 });
    mockVerify.mockResolvedValue("not_found");
    mockCharge.mockResolvedValue({ outcome: "success", reference: "SUBCHG-c1-2", message: "ok" });

    const s = await runSubscriptionBilling(NOW);

    expect(mockCharge).toHaveBeenCalledWith(expect.objectContaining({ reference: "SUBCHG-c1-2" }));
    expect(s.charged).toBe(1);
  });

  it("a configuration problem (bad API key) is not the customer's fault: attempt released, no email, error reported", async () => {
    due();
    mockDb.subscriptionCycle.updateMany
      .mockResolvedValueOnce({ count: 0 }) // expire
      .mockResolvedValueOnce({ count: 1 }) // claim
      .mockResolvedValueOnce({ count: 1 }); // release
    mockCharge.mockResolvedValue({ outcome: "config", reference: "r", message: "Invalid key" });

    const s = await runSubscriptionBilling(NOW);

    expect(s.errors[0]).toContain("Paystack configuration problem");
    expect(s.failed).toBe(0);
    expect(mockEmail).not.toHaveBeenCalled();
    const release = mockDb.subscriptionCycle.updateMany.mock.calls[2][0];
    expect(release.data).toEqual({ attempts: 0 });
  });
});
