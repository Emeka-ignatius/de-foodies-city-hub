import { describe, it, expect, vi, beforeEach } from "vitest";

const { tx, mockDb, mockAfterPreorder } = vi.hoisted(() => {
  const tx = {
    instantOrder: { updateMany: vi.fn(), findUniqueOrThrow: vi.fn() },
    orderStatusHistory: { create: vi.fn() },
  };
  const mockDb = {
    instantOrder: { findUnique: vi.fn(), updateMany: vi.fn() },
    orderStatusHistory: { create: vi.fn() },
    $transaction: vi.fn(async (cb: (t: typeof tx) => unknown) => cb(tx)),
  };
  return { tx, mockDb, mockAfterPreorder: vi.fn() };
});
vi.mock("../../lib/db", () => ({ db: mockDb }));
vi.mock("../../lib/preorder-service", () => ({ afterPreorderPaid: mockAfterPreorder }));

import { markOrderPaid, changeOrderStatus, reportDeliveryIssue, claimDelivery } from "../../lib/order-service";
import { orderBus } from "../../lib/order-events";

const order = {
  id: "o1",
  orderNumber: "DF-1",
  branchId: "b1",
  status: "AWAITING_PAYMENT",
  paymentStatus: "PENDING",
  totalAmount: "10000.00",
  fulfillmentType: "DELIVERY",
  createdAt: new Date(),
  items: [{ quantity: 2 }],
};

describe("markOrderPaid", () => {
  beforeEach(() => vi.clearAllMocks());

  it("rejects when paid amount differs from server total", async () => {
    mockDb.instantOrder.findUnique.mockResolvedValueOnce(order);
    // payable = 10000 + 1500 delivery + 750 tax = 12250 NGN
    await expect(markOrderPaid({ orderNumber: "DF-1", reference: "r", paidKobo: 1000000 })).rejects.toThrow(
      "Paid amount does not match"
    );
    expect(mockDb.$transaction).not.toHaveBeenCalled();
  });

  it("confirms order, writes history and broadcasts once", async () => {
    mockDb.instantOrder.findUnique.mockResolvedValue({ ...order, status: "CONFIRMED" });
    tx.instantOrder.updateMany.mockResolvedValueOnce({ count: 1 });
    tx.instantOrder.findUniqueOrThrow.mockResolvedValueOnce(order);
    const seen = vi.fn();
    orderBus.once("order", seen);

    const res = await markOrderPaid({ orderNumber: "DF-1", reference: "r", paidKobo: 1225000 });

    expect(res.processed).toBe(1);
    expect(tx.orderStatusHistory.create).toHaveBeenCalled();
    expect(seen).toHaveBeenCalledWith(expect.objectContaining({ orderNumber: "DF-1", type: "order.paid" }));
  });

  it("numbers a paid pre-order but keeps it off the kitchen feed until it is released", async () => {
    const held = { ...order, isPreorder: true, preorderHold: true };
    mockDb.instantOrder.findUnique.mockResolvedValue({ ...held, status: "CONFIRMED" });
    tx.instantOrder.updateMany.mockResolvedValueOnce({ count: 1 });
    tx.instantOrder.findUniqueOrThrow.mockResolvedValueOnce(held);
    const seen = vi.fn();
    orderBus.once("order", seen);

    const res = await markOrderPaid({ orderNumber: "DF-1", reference: "r", paidKobo: 1225000 });

    expect(res.processed).toBe(1);
    expect(mockAfterPreorder).toHaveBeenCalledWith("DF-1");
    expect(seen).not.toHaveBeenCalled();
    orderBus.removeAllListeners("order");
  });

  it("does not number or announce a pre-order twice when the payment is replayed", async () => {
    mockDb.instantOrder.findUnique.mockResolvedValue({ ...order, isPreorder: true, preorderHold: true });
    tx.instantOrder.updateMany.mockResolvedValueOnce({ count: 0 });
    await markOrderPaid({ orderNumber: "DF-1", reference: "r", paidKobo: 1225000 });
    expect(mockAfterPreorder).not.toHaveBeenCalled();
  });

  it("is idempotent on replay", async () => {
    mockDb.instantOrder.findUnique.mockResolvedValue(order);
    tx.instantOrder.updateMany.mockResolvedValueOnce({ count: 0 });
    const res = await markOrderPaid({ orderNumber: "DF-1", reference: "r", paidKobo: 1225000 });
    expect(res.processed).toBe(0);
    expect(tx.orderStatusHistory.create).not.toHaveBeenCalled();
  });
});

describe("changeOrderStatus", () => {
  beforeEach(() => vi.clearAllMocks());
  const paid = { ...order, status: "CONFIRMED", paymentStatus: "PAID" };

  it("blocks unpaid orders", async () => {
    mockDb.instantOrder.findUnique.mockResolvedValueOnce(order);
    await expect(
      changeOrderStatus({ orderId: "o1", to: "PREPARING" as never, role: "KITCHEN_STAFF" as never, userId: "u" })
    ).rejects.toThrow("not been paid");
  });

  it("blocks a role that may not make the transition", async () => {
    mockDb.instantOrder.findUnique.mockResolvedValueOnce(paid);
    await expect(
      changeOrderStatus({ orderId: "o1", to: "DELIVERED" as never, role: "KITCHEN_STAFF" as never, userId: "u" })
    ).rejects.toThrow("cannot move order");
  });

  it("blocks staff tied to a different branch, and lets staff of the order's own branch through", async () => {
    mockDb.instantOrder.findUnique.mockResolvedValue(paid);
    await expect(
      changeOrderStatus({ orderId: "o1", to: "PREPARING" as never, role: "KITCHEN_STAFF" as never, userId: "u", staffBranchId: "b2" })
    ).rejects.toThrow("belongs to another branch");
    expect(mockDb.instantOrder.updateMany).not.toHaveBeenCalled();
    mockDb.instantOrder.updateMany.mockResolvedValueOnce({ count: 1 });
    const res = await changeOrderStatus({ orderId: "o1", to: "PREPARING" as never, role: "KITCHEN_STAFF" as never, userId: "u", staffBranchId: "b1" });
    expect(res.status).toBe("PREPARING");
  });

  it("advances and records history for kitchen staff", async () => {
    mockDb.instantOrder.findUnique.mockResolvedValue(paid);
    mockDb.instantOrder.updateMany.mockResolvedValueOnce({ count: 1 });
    const res = await changeOrderStatus({
      orderId: "o1",
      to: "PREPARING" as never,
      role: "KITCHEN_STAFF" as never,
      userId: "u",
    });
    expect(res.status).toBe("PREPARING");
    expect(mockDb.orderStatusHistory.create).toHaveBeenCalled();
  });

  it("fails if another staff member already moved the order", async () => {
    mockDb.instantOrder.findUnique.mockResolvedValueOnce(paid);
    mockDb.instantOrder.updateMany.mockResolvedValueOnce({ count: 0 });
    await expect(
      changeOrderStatus({ orderId: "o1", to: "PREPARING" as never, role: "KITCHEN_STAFF" as never, userId: "u" })
    ).rejects.toThrow("updated by someone else");
  });
});

describe("delivery flow", () => {
  beforeEach(() => vi.clearAllMocks());
  const ready = { ...order, status: "READY", paymentStatus: "PAID", assignedAgentId: "rider" };

  it("a rider can't move a delivery that belongs to another rider, or one nobody has taken", async () => {
    mockDb.instantOrder.findUnique.mockResolvedValue({ ...ready, assignedAgentId: "someone-else" });
    await expect(
      changeOrderStatus({ orderId: "o1", to: "OUT_FOR_DELIVERY" as never, role: "DELIVERY_AGENT" as never, userId: "rider" })
    ).rejects.toThrow("isn't assigned to you");
    mockDb.instantOrder.findUnique.mockResolvedValue({ ...ready, assignedAgentId: null });
    await expect(
      changeOrderStatus({ orderId: "o1", to: "OUT_FOR_DELIVERY" as never, role: "DELIVERY_AGENT" as never, userId: "rider" })
    ).rejects.toThrow("isn't assigned to you");
    expect(mockDb.instantOrder.updateMany).not.toHaveBeenCalled();
  });

  it("an admin can still move any delivery", async () => {
    mockDb.instantOrder.findUnique.mockResolvedValue({ ...ready, assignedAgentId: "someone-else" });
    mockDb.instantOrder.updateMany.mockResolvedValueOnce({ count: 1 });
    const res = await changeOrderStatus({ orderId: "o1", to: "OUT_FOR_DELIVERY" as never, role: "ADMIN" as never, userId: "a" });
    expect(res.status).toBe("OUT_FOR_DELIVERY");
  });

  it("taking a delivery only works while it is ready, paid and unclaimed (first tap wins)", async () => {
    mockDb.instantOrder.updateMany.mockResolvedValueOnce({ count: 1 });
    mockDb.instantOrder.findUnique.mockResolvedValue(ready);
    await claimDelivery("rider", "o1");
    expect(mockDb.instantOrder.updateMany).toHaveBeenCalledWith({
      where: { id: "o1", fulfillmentType: "DELIVERY", paymentStatus: "PAID", status: "READY", assignedAgentId: null },
      data: { assignedAgentId: "rider" },
    });
    mockDb.instantOrder.updateMany.mockResolvedValueOnce({ count: 0 });
    await expect(claimDelivery("rider2", "o1")).rejects.toThrow("already took");
  });

  it("lets a delivery agent dispatch a delivery order", async () => {
    mockDb.instantOrder.findUnique.mockResolvedValue(ready);
    mockDb.instantOrder.updateMany.mockResolvedValueOnce({ count: 1 });
    const res = await changeOrderStatus({
      orderId: "o1",
      to: "OUT_FOR_DELIVERY" as never,
      role: "DELIVERY_AGENT" as never,
      userId: "rider",
    });
    expect(res.status).toBe("OUT_FOR_DELIVERY");
  });

  it("refuses to dispatch a pickup order", async () => {
    mockDb.instantOrder.findUnique.mockResolvedValueOnce({ ...ready, fulfillmentType: "PICKUP" });
    await expect(
      changeOrderStatus({
        orderId: "o1",
        to: "OUT_FOR_DELIVERY" as never,
        role: "DELIVERY_AGENT" as never,
        userId: "rider",
      })
    ).rejects.toThrow("Only delivery orders");
  });

  it("records an issue without changing the order status", async () => {
    mockDb.instantOrder.findUnique.mockResolvedValue({ ...ready, status: "OUT_FOR_DELIVERY" });
    await reportDeliveryIssue({ orderId: "o1", userId: "rider", reason: "Customer unreachable" });
    expect(mockDb.orderStatusHistory.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ status: "OUT_FOR_DELIVERY", note: "ISSUE: Customer unreachable" }),
    });
    expect(mockDb.instantOrder.updateMany).not.toHaveBeenCalled();
  });
describe("pickup / dine-in completion", () => {
  beforeEach(() => vi.clearAllMocks());
  const ready = (type: string) => ({ ...order, status: "READY", paymentStatus: "PAID", fulfillmentType: type });

  it("kitchen can mark a DINE_IN order served (READY -> DELIVERED)", async () => {
    mockDb.instantOrder.findUnique.mockResolvedValue(ready("DINE_IN"));
    mockDb.instantOrder.updateMany.mockResolvedValueOnce({ count: 1 });
    const res = await changeOrderStatus({ orderId: "o1", to: "DELIVERED" as never, role: "KITCHEN_STAFF" as never, userId: "k" });
    expect(res.status).toBe("DELIVERED");
  });

  it("kitchen can mark a PICKUP order collected", async () => {
    mockDb.instantOrder.findUnique.mockResolvedValue(ready("PICKUP"));
    mockDb.instantOrder.updateMany.mockResolvedValueOnce({ count: 1 });
    await expect(
      changeOrderStatus({ orderId: "o1", to: "DELIVERED" as never, role: "KITCHEN_STAFF" as never, userId: "k" })
    ).resolves.toMatchObject({ status: "DELIVERED" });
  });

  it("kitchen cannot mark a DELIVERY order delivered", async () => {
    mockDb.instantOrder.findUnique.mockResolvedValue(ready("DELIVERY"));
    await expect(
      changeOrderStatus({ orderId: "o1", to: "DELIVERED" as never, role: "KITCHEN_STAFF" as never, userId: "k" })
    ).rejects.toThrow("cannot move order");
  });

  it("a dine-in order can never be sent 'out for delivery'", async () => {
    mockDb.instantOrder.findUnique.mockResolvedValue(ready("DINE_IN"));
    await expect(
      changeOrderStatus({ orderId: "o1", to: "OUT_FOR_DELIVERY" as never, role: "ADMIN" as never, userId: "a" })
    ).rejects.toThrow("Only delivery orders");
  });
});
});
