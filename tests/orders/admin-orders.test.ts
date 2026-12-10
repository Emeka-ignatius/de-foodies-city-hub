import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockDb, mockRefund, mockMail, mockChange } = vi.hoisted(() => ({
  mockDb: {
    instantOrder: { findUnique: vi.fn(), updateMany: vi.fn(), update: vi.fn(), count: vi.fn(), findMany: vi.fn() },
    orderStatusHistory: { create: vi.fn() },
    $transaction: vi.fn(async (ops: unknown[]) => ops),
  },
  mockRefund: vi.fn(),
  mockMail: vi.fn(),
  mockChange: vi.fn(),
}));
vi.mock("../../lib/db", () => ({ db: mockDb }));
vi.mock("../../lib/paystack-server", () => ({ refundTransaction: mockRefund }));
vi.mock("../../lib/order-emails", () => ({ emailOrderCancelled: mockMail }));
vi.mock("../../lib/order-service", () => ({ announceOrder: vi.fn(), changeOrderStatus: mockChange }));

import { adminSetStatus, cancelOrder, isRunningLong, listAdminOrders, refundLatePayment, retryRefund } from "../../lib/admin-orders-service";

const admin = { id: "adm", role: "ADMIN" };
const paidOrder = { id: "o1", orderNumber: "DF-1", status: "PREPARING", paymentStatus: "PAID", paymentReference: "ref_1", guestEmail: "c@x.com", user: null };

beforeEach(() => {
  vi.clearAllMocks();
  mockDb.instantOrder.updateMany.mockResolvedValue({ count: 1 });
  mockRefund.mockResolvedValue({ outcome: "accepted", message: "ok" });
});

describe("running long", () => {
  const now = new Date("2026-11-02T12:00:00Z");
  const ago = (m: number) => new Date(now.getTime() - m * 60_000);

  it("kitchen steps are judged against the dishes' prep time plus 15 minutes", () => {
    expect(isRunningLong("PREPARING", ago(34), ago(10), 20, now)).toBe(false);
    expect(isRunningLong("PREPARING", ago(36), ago(10), 20, now)).toBe(true);
    expect(isRunningLong("CONFIRMED", ago(70), ago(70), 45, now)).toBe(true);
  });
  it("ready orders wait 30 minutes and deliveries 75 before being flagged", () => {
    expect(isRunningLong("READY", ago(60), ago(29), 20, now)).toBe(false);
    expect(isRunningLong("READY", ago(60), ago(31), 20, now)).toBe(true);
    expect(isRunningLong("OUT_FOR_DELIVERY", ago(100), ago(74), 20, now)).toBe(false);
    expect(isRunningLong("OUT_FOR_DELIVERY", ago(100), ago(76), 20, now)).toBe(true);
  });
  it("finished or unpaid orders are never running long", () => {
    for (const s of ["DELIVERED", "CANCELLED", "AWAITING_PAYMENT"]) expect(isRunningLong(s, ago(999), ago(999), 20, now)).toBe(false);
  });
});

describe("cancelling an order", () => {
  it("needs a reason", async () => {
    await expect(cancelOrder(admin, "o1", " ")).rejects.toThrow("reason");
  });

  it("cancels a paid order, refunds it through Paystack, marks it refunded and emails the customer", async () => {
    mockDb.instantOrder.findUnique.mockResolvedValue(paidOrder);
    const r = await cancelOrder(admin, "o1", "Kitchen ran out");
    expect(mockDb.instantOrder.updateMany).toHaveBeenCalledWith({ where: { id: "o1", status: "PREPARING" }, data: { status: "CANCELLED" } });
    expect(mockRefund).toHaveBeenCalledWith("ref_1", expect.stringContaining("DF-1"));
    expect(mockDb.instantOrder.update).toHaveBeenCalledWith({ where: { id: "o1" }, data: { paymentStatus: "REFUNDED" } });
    expect(mockMail).toHaveBeenCalledWith("o1", "started");
    expect(r).toMatchObject({ paid: true, refunded: true });
  });

  it("when the refund fails the order is still cancelled and flagged so it can be retried", async () => {
    mockDb.instantOrder.findUnique.mockResolvedValue(paidOrder);
    mockRefund.mockResolvedValue({ outcome: "failed", message: "Insufficient balance" });
    const r = await cancelOrder(admin, "o1", "Kitchen ran out");
    expect(r.refunded).toBe(false);
    expect(r.message).toContain("Insufficient balance");
    expect(mockDb.instantOrder.update).not.toHaveBeenCalled(); // still PAID, so it shows under "Needs refund"
    expect(mockDb.orderStatusHistory.create.mock.calls.at(-1)![0].data.note).toContain("REFUND NEEDED");
    expect(mockMail).toHaveBeenCalledWith("o1", "pending"); // the customer is told the refund is being handled
  });

  it("an unpaid order is just cancelled: no refund attempt", async () => {
    mockDb.instantOrder.findUnique.mockResolvedValue({ ...paidOrder, status: "AWAITING_PAYMENT", paymentStatus: "PENDING" });
    const r = await cancelOrder(admin, "o1", "Customer asked");
    expect(mockRefund).not.toHaveBeenCalled();
    expect(r.paid).toBe(false);
    expect(mockMail).not.toHaveBeenCalled(); // they never paid, so no "cancelled" email
  });

  it("won't cancel a delivered or already-cancelled order", async () => {
    mockDb.instantOrder.findUnique.mockResolvedValue({ ...paidOrder, status: "DELIVERED" });
    await expect(cancelOrder(admin, "o1", "oops")).rejects.toThrow("delivered");
    mockDb.instantOrder.findUnique.mockResolvedValue({ ...paidOrder, status: "CANCELLED" });
    await expect(cancelOrder(admin, "o1", "oops")).rejects.toThrow("already cancelled");
    expect(mockRefund).not.toHaveBeenCalled();
  });

  it("a double click can't refund twice: the status change is compare-and-set", async () => {
    mockDb.instantOrder.findUnique.mockResolvedValue(paidOrder);
    mockDb.instantOrder.updateMany.mockResolvedValue({ count: 0 });
    await expect(cancelOrder(admin, "o1", "Kitchen ran out")).rejects.toThrow("Someone else");
    expect(mockRefund).not.toHaveBeenCalled();
  });

  it("with no payment reference it asks for a manual refund instead of guessing", async () => {
    mockDb.instantOrder.findUnique.mockResolvedValue({ ...paidOrder, paymentReference: null });
    const r = await cancelOrder(admin, "o1", "Kitchen ran out");
    expect(mockRefund).not.toHaveBeenCalled();
    expect(r.refunded).toBe(false);
  });
});

describe("refund retry and late payments", () => {
  it("retry only applies to cancelled-but-still-paid orders", async () => {
    mockDb.instantOrder.findUnique.mockResolvedValue({ ...paidOrder, status: "CANCELLED" });
    expect(await retryRefund(admin, "o1")).toMatchObject({ refunded: true });
    mockDb.instantOrder.findUnique.mockResolvedValue({ ...paidOrder, status: "CANCELLED", paymentStatus: "REFUNDED" });
    await expect(retryRefund(admin, "o1")).rejects.toThrow("doesn't need a refund");
  });

  it("a payment that arrives after cancellation is sent straight back", async () => {
    mockDb.instantOrder.findUnique.mockResolvedValue({ ...paidOrder, status: "CANCELLED" });
    await refundLatePayment("DF-1");
    expect(mockRefund).toHaveBeenCalledWith("ref_1", expect.any(String));
  });
});

describe("admin status override", () => {
  it("refuses cancelling here (so refunds can't be skipped) and awaiting-payment", async () => {
    await expect(adminSetStatus(admin, "o1", "CANCELLED")).rejects.toThrow("Cancel order");
    await expect(adminSetStatus(admin, "o1", "AWAITING_PAYMENT")).rejects.toThrow("awaiting payment");
    await expect(adminSetStatus(admin, "o1", "BOGUS")).rejects.toThrow("valid status");
    expect(mockChange).not.toHaveBeenCalled();
  });

  it("turns known failures into readable messages", async () => {
    mockChange.mockRejectedValue(new Error("Order has not been paid"));
    await expect(adminSetStatus(admin, "o1", "READY")).rejects.toThrow("hasn't been paid");
    mockChange.mockRejectedValue(new Error("Only delivery orders can be dispatched"));
    await expect(adminSetStatus(admin, "o1", "OUT_FOR_DELIVERY")).rejects.toThrow("Only delivery orders");
  });
});

describe("the lists behind the Overview cards", () => {
  const now = new Date("2026-11-02T12:00:00Z");
  const whereFor = async (filters: Parameters<typeof listAdminOrders>[0]) => {
    mockDb.instantOrder.count.mockResolvedValue(0);
    mockDb.instantOrder.findMany.mockResolvedValue([]);
    await listAdminOrders(filters, now);
    return mockDb.instantOrder.count.mock.calls.at(-1)![0].where;
  };

  it("today: paid, not cancelled, since midnight in Lagos", async () => {
    expect(await whereFor({ view: "today" })).toEqual({ paymentStatus: "PAID", status: { not: "CANCELLED" }, createdAt: { gte: new Date("2026-11-01T23:00:00Z") } });
  });

  it("in progress: paid and unfinished, leaving out pre-orders still held", async () => {
    expect(await whereFor({ view: "active" })).toEqual({ paymentStatus: "PAID", status: { in: ["CONFIRMED", "PREPARING", "READY", "OUT_FOR_DELIVERY"] }, preorderHold: false });
  });

  it("ready: a status chosen with the view is kept", async () => {
    expect(await whereFor({ view: "active", status: "READY" })).toMatchObject({ status: "READY", paymentStatus: "PAID", preorderHold: false });
  });
});
