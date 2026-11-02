import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockDb } = vi.hoisted(() => ({
  mockDb: {
    subscription: { findUnique: vi.fn(), update: vi.fn(), findFirst: vi.fn() },
    subscriptionItem: { deleteMany: vi.fn(), createMany: vi.fn() },
    subscriptionCycle: { findFirst: vi.fn(), create: vi.fn(), update: vi.fn(), updateMany: vi.fn(), deleteMany: vi.fn() },
    mealPlanSettings: { findUnique: vi.fn() },
    $transaction: vi.fn(async (ops: unknown[]) => ops),
  },
}));
vi.mock("../../lib/db", () => ({ db: mockDb }));
const { mockValidate } = vi.hoisted(() => ({ mockValidate: vi.fn() }));
vi.mock("../../lib/subscription-service", () => ({ validateDishSelection: (...a: unknown[]) => mockValidate(...a) }));

import { cancelSubscription, pauseSubscription, resumeSubscription, skipNextDelivery, updateSubscriptionDishes } from "../../lib/subscription-lifecycle";

const sub = (over = {}) => ({
  id: "s1",
  userId: "u1",
  status: "ACTIVE",
  nextDeliveryDate: new Date(2026, 10, 8), // Sun 8 Nov
  weeksCoveredSnapshot: 1,
  mealsPerDelivery: 7,
  mealPriceSnapshot: 1000,
  discountPercentSnapshot: 0,
  deliveryFeeSnapshot: 500,
  ...over,
});

describe("subscription lifecycle", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockDb.mealPlanSettings.findUnique.mockResolvedValue({ changeCutoffHours: 48 });
  });

  it("refuses to act on someone else's subscription", async () => {
    mockDb.subscription.findUnique.mockResolvedValue(sub({ userId: "other" }));
    await expect(pauseSubscription("s1", "u1")).rejects.toThrow("Subscription not found");
  });

  it("pauses an active plan only", async () => {
    mockDb.subscription.findUnique.mockResolvedValue(sub({ status: "PAUSED" }));
    await expect(pauseSubscription("s1", "u1")).rejects.toThrow("Only an active plan");
    mockDb.subscription.findUnique.mockResolvedValue(sub());
    await pauseSubscription("s1", "u1");
    expect(mockDb.subscription.update).toHaveBeenCalledWith({ where: { id: "s1" }, data: { status: "PAUSED" } });
  });

  it("skips the next open delivery and records it as SKIPPED", async () => {
    mockDb.subscription.findUnique.mockResolvedValue(sub());
    mockDb.subscriptionCycle.findFirst.mockResolvedValue(null);
    const now = new Date(2026, 10, 1); // a week out: still open
    const res = await skipNextDelivery("s1", "u1", now);
    expect(res.skippedDate.getDate()).toBe(8);
    expect(mockDb.subscriptionCycle.create.mock.calls[0][0].data).toMatchObject({ status: "SKIPPED", amount: 7500 });
  });

  it("skips the FOLLOWING delivery when the next one is already paid", async () => {
    mockDb.subscription.findUnique.mockResolvedValue(sub());
    mockDb.subscriptionCycle.findFirst
      .mockResolvedValueOnce({ id: "c1", status: "CHARGED", orderId: null }) // 8 Nov paid
      .mockResolvedValueOnce(null) // 15 Nov free (check in loop)
      .mockResolvedValueOnce(null); // 15 Nov existing lookup
    const res = await skipNextDelivery("s1", "u1", new Date(2026, 10, 1));
    expect(res.skippedDate.getDate()).toBe(15);
  });

  it("skips the following delivery when the next one is inside the cutoff", async () => {
    mockDb.subscription.findUnique.mockResolvedValue(sub());
    mockDb.subscriptionCycle.findFirst.mockResolvedValue(null);
    const res = await skipNextDelivery("s1", "u1", new Date(2026, 10, 7)); // 8 Nov is < 48h away
    expect(res.skippedDate.getDate()).toBe(15);
  });

  it("resume jumps past unpaid deliveries that fell inside the pause", async () => {
    mockDb.subscription.findUnique.mockResolvedValue(sub({ status: "PAUSED" }));
    mockDb.subscriptionCycle.findFirst.mockResolvedValue(null); // nothing paid pending
    const res = await resumeSubscription("s1", "u1", new Date(2026, 10, 20));
    expect(res.nextDeliveryDate.getDate()).toBe(29); // first Sunday >48h away
    const skipCall = mockDb.subscriptionCycle.updateMany.mock.calls[0][0];
    expect(skipCall.data.status).toBe("SKIPPED");
  });

  it("resume keeps the date of a delivery that is already paid", async () => {
    mockDb.subscription.findUnique.mockResolvedValue(sub({ status: "PAUSED" }));
    mockDb.subscriptionCycle.findFirst.mockResolvedValue({ id: "c1", status: "CHARGED", orderId: null });
    const res = await resumeSubscription("s1", "u1", new Date(2026, 10, 20));
    expect(res.nextDeliveryDate.getDate()).toBe(8);
  });

  it("cancel removes unpaid future deliveries but not paid ones", async () => {
    mockDb.subscription.findUnique.mockResolvedValue(sub());
    await cancelSubscription("s1", "u1");
    expect(mockDb.subscriptionCycle.deleteMany).toHaveBeenCalledWith({
      where: { subscriptionId: "s1", status: { in: ["SCHEDULED", "FAILED"] } },
    });
  });
});

describe("changing dishes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockDb.mealPlanSettings.findUnique.mockResolvedValue({ changeCutoffHours: 48 });
    mockValidate.mockResolvedValue(undefined);
  });
  const items = [{ menuItemId: "m2", quantity: 7 }];

  it("replaces the dishes while the next delivery is still open for changes", async () => {
    mockDb.subscription.findUnique.mockResolvedValue(sub());
    await updateSubscriptionDishes("s1", "u1", items, new Date(2026, 10, 1)); // a week before 8 Nov
    expect(mockValidate).toHaveBeenCalledWith(items, 7);
    expect(mockDb.subscriptionItem.deleteMany).toHaveBeenCalledWith({ where: { subscriptionId: "s1" } });
    expect(mockDb.subscriptionItem.createMany.mock.calls[0][0].data).toEqual([
      { subscriptionId: "s1", menuItemId: "m2", quantity: 7 },
    ]);
  });

  it("is locked once the next delivery is inside the cutoff window", async () => {
    mockDb.subscription.findUnique.mockResolvedValue(sub());
    await expect(updateSubscriptionDishes("s1", "u1", items, new Date(2026, 10, 7))).rejects.toThrow("already being prepared");
    expect(mockDb.subscriptionItem.deleteMany).not.toHaveBeenCalled();
  });

  it("a paused plan with nothing paid pending can always change dishes", async () => {
    mockDb.subscription.findUnique.mockResolvedValue(sub({ status: "PAUSED" }));
    mockDb.subscriptionCycle.findFirst.mockResolvedValue(null);
    await updateSubscriptionDishes("s1", "u1", items, new Date(2026, 10, 7));
    expect(mockDb.subscriptionItem.createMany).toHaveBeenCalled();
  });

  it("rejects an invalid selection without touching the saved dishes", async () => {
    mockDb.subscription.findUnique.mockResolvedValue(sub());
    mockValidate.mockRejectedValue(new Error("Choose exactly 7 meals (you chose 5)"));
    await expect(updateSubscriptionDishes("s1", "u1", items, new Date(2026, 10, 1))).rejects.toThrow("Choose exactly 7 meals");
    expect(mockDb.subscriptionItem.deleteMany).not.toHaveBeenCalled();
  });

  it("refuses someone else's plan and cancelled plans", async () => {
    mockDb.subscription.findUnique.mockResolvedValue(sub({ userId: "other" }));
    await expect(updateSubscriptionDishes("s1", "u1", items)).rejects.toThrow("Subscription not found");
    mockDb.subscription.findUnique.mockResolvedValue(sub({ status: "CANCELLED" }));
    await expect(updateSubscriptionDishes("s1", "u1", items)).rejects.toThrow("can't be changed");
  });
});
