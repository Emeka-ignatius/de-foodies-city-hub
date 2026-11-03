import { FulfillmentStatus, PaymentStatus, Role } from "@prisma/client";
import { db } from "./db";
import { computePayable } from "./pricing";
import { canRoleTransitionStatus } from "./auth-guard";
import { publishOrderEvent } from "./order-events";

async function emit(orderNumber: string, type: "order.paid" | "order.status" | "order.issue") {
  const o = await db.instantOrder.findUnique({
    where: { orderNumber },
    include: { items: { select: { quantity: true } } },
  });
  if (!o) return;
  publishOrderEvent({
    type,
    orderId: o.id,
    orderNumber: o.orderNumber,
    branchId: o.branchId,
    status: o.status,
    totalAmount: o.totalAmount.toString(),
    itemsCount: o.items.reduce((n, i) => n + i.quantity, 0),
    createdAt: o.createdAt.toISOString(),
    fulfillmentType: o.fulfillmentType,
    tableNumber: o.tableNumber,
  });
}

/** Broadcasts an order's current state to the live kitchen/delivery feeds. */
export const announceOrder = emit;

/**
 * Single code path for confirming payment (used by both webhook and client verify).
 * Idempotent: returns processed = 0 when the order was already confirmed.
 */
export async function markOrderPaid(opts: {
  orderNumber: string;
  reference: string;
  paidKobo?: number;
}) {
  const order = await db.instantOrder.findUnique({
    where: { orderNumber: opts.orderNumber },
    select: { totalAmount: true, fulfillmentType: true },
  });
  if (!order) throw new Error(`Order ${opts.orderNumber} not found`);

  if (opts.paidKobo !== undefined) {
    const expected = computePayable(order.totalAmount.toString(), order.fulfillmentType).totalKobo;
    if (opts.paidKobo !== expected) {
      throw new Error("Paid amount does not match order total");
    }
  }

  const processed = await db.$transaction(async (tx) => {
    const updated = await tx.instantOrder.updateMany({
      where: {
        orderNumber: opts.orderNumber,
        paymentStatus: PaymentStatus.PENDING,
        status: FulfillmentStatus.AWAITING_PAYMENT,
      },
      data: {
        paymentStatus: PaymentStatus.PAID,
        status: FulfillmentStatus.CONFIRMED,
        paymentReference: opts.reference,
      },
    });
    if (updated.count === 1) {
      const o = await tx.instantOrder.findUniqueOrThrow({ where: { orderNumber: opts.orderNumber } });
      await tx.orderStatusHistory.create({
        data: { orderId: o.id, status: FulfillmentStatus.CONFIRMED, note: "Payment confirmed" },
      });
    }
    return updated.count;
  });

  if (processed === 1) await emit(opts.orderNumber, "order.paid");
  return { processed };
}

/** Role-guarded status change with audit trail + live broadcast. */
export async function changeOrderStatus(opts: {
  orderId: string;
  to: FulfillmentStatus;
  role: Role;
  userId: string;
  note?: string;
}) {
  const order = await db.instantOrder.findUnique({ where: { id: opts.orderId } });
  if (!order) throw new Error("Order not found");
  if (order.paymentStatus !== PaymentStatus.PAID) throw new Error("Order has not been paid");
  // "Out for delivery" only makes sense for delivery orders. Pickup and dine-in go READY -> DELIVERED (collected / served).
  if (opts.to === FulfillmentStatus.OUT_FOR_DELIVERY && order.fulfillmentType !== "DELIVERY") {
    throw new Error("Only delivery orders can be dispatched");
  }
  if (!canRoleTransitionStatus(opts.role, order.status, opts.to, order.fulfillmentType)) {
    throw new Error(`Role ${opts.role} cannot move order from ${order.status} to ${opts.to}`);
  }

  // Compare-and-set so two staff clicking at once can't double-advance.
  const res = await db.instantOrder.updateMany({
    where: { id: order.id, status: order.status },
    data: { status: opts.to },
  });
  if (res.count === 0) throw new Error("Order was updated by someone else — refresh");

  await db.orderStatusHistory.create({
    data: { orderId: order.id, status: opts.to, changedByUserId: opts.userId, note: opts.note },
  });
  await emit(order.orderNumber, "order.status");
  return { orderNumber: order.orderNumber, status: opts.to };
}

const ACTIVE_STATUSES = [
  FulfillmentStatus.CONFIRMED,
  FulfillmentStatus.PREPARING,
  FulfillmentStatus.READY,
  FulfillmentStatus.OUT_FOR_DELIVERY,
];

export async function listKitchenOrders() {
  const rows = await db.instantOrder.findMany({
    where: { status: { in: ACTIVE_STATUSES }, paymentStatus: PaymentStatus.PAID },
    include: { items: { select: { quantity: true } } },
    orderBy: { createdAt: "asc" },
    take: 100,
  });
  return rows.map((o) => ({
    id: o.id,
    orderNumber: o.orderNumber,
    status: o.status,
    totalAmount: o.totalAmount.toString(),
    createdAt: o.createdAt.toISOString(),
    itemsCount: o.items.reduce((n, i) => n + i.quantity, 0),
    fulfillmentType: o.fulfillmentType,
    tableNumber: o.tableNumber,
  }));
}

const STATUS_TO_STEP: Record<FulfillmentStatus, string> = {
  AWAITING_PAYMENT: "confirmed",
  CONFIRMED: "confirmed",
  PREPARING: "preparing",
  READY: "ready",
  OUT_FOR_DELIVERY: "out_for_delivery",
  DELIVERED: "delivered",
  CANCELLED: "cancelled",
};

const STAFF: Role[] = [Role.SYSTEM_ADMIN, Role.ADMIN, Role.KITCHEN_STAFF, Role.DELIVERY_AGENT];

/** Returns a tracking snapshot only to the order's owner (or staff). */
export async function getTrackingSnapshot(orderNumber: string, viewer: { id: string; role: Role }) {
  const o = await db.instantOrder.findUnique({
    where: { orderNumber },
    include: { items: true, branch: { select: { name: true } } },
  });
  if (!o) return null;
  if (o.userId !== viewer.id && !STAFF.includes(viewer.role)) return null;

  let pay = computePayable(o.totalAmount.toString(), o.fulfillmentType);
  if (o.subscriptionCycleId) {
    // Meal-prep deliveries are priced from the subscription's frozen prices: no menu tax on top.
    const cycle = await db.subscriptionCycle.findUnique({
      where: { id: o.subscriptionCycleId },
      include: { subscription: { select: { deliveryFeeSnapshot: true } } },
    });
    const fee = Number(cycle?.subscription.deliveryFeeSnapshot ?? 0);
    const total = Number(o.totalAmount);
    pay = { subtotal: (total - fee).toFixed(2), deliveryFee: fee.toFixed(2), tax: "0.00", total: total.toFixed(2), totalKobo: Math.round(total * 100) };
  }

  return {
    orderId: o.id,
    orderNumber: o.orderNumber,
    placedAt: o.createdAt.toISOString(),
    fulfillmentType: o.fulfillmentType.toLowerCase().replace("_", "-"),
    fulfillmentDetails: {
      address: o.deliveryAddress ?? undefined,
      phone: o.guestPhone ?? undefined,
      branch: o.branch.name,
      tableNumber: o.tableNumber ?? undefined,
    },
    status: STATUS_TO_STEP[o.status],
    awaitingPayment: o.status === FulfillmentStatus.AWAITING_PAYMENT,
    estimatedMinutesRemaining: 15,
    isDelayed: false,
    items: o.items.map((i) => {
      const mods = JSON.parse(i.modifiersSnapshotJson || "[]") as { name: string; priceDelta: string }[];
      const unit = Number(i.unitPriceSnapshot);
      return {
        id: i.id,
        title: i.itemNameSnapshot,
        unit: null,
        imageUrl: null,
        quantity: i.quantity,
        lineUnitPrice: unit,
        lineTotal: unit * i.quantity,
        selectedModifiers: mods.map((m) => ({
          groupName: "Extra",
          optionName: m.name,
          priceDelta: Number(m.priceDelta),
        })),
      };
    }),
    subtotal: Number(pay.subtotal),
    deliveryFee: Number(pay.deliveryFee),
    taxAndFees: Number(pay.tax),
    total: Number(pay.total),
  };
}

export async function listMyOrders(userId: string) {
  const rows = await db.instantOrder.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    take: 20,
    select: { orderNumber: true, status: true, totalAmount: true, createdAt: true },
  });
  return rows.map((r) => ({
    ...r,
    totalAmount: r.totalAmount.toString(),
    createdAt: r.createdAt.toISOString(),
  }));
}

export async function listDeliveryOrders() {
  const rows = await db.instantOrder.findMany({
    where: {
      fulfillmentType: "DELIVERY",
      paymentStatus: PaymentStatus.PAID,
      status: { in: [FulfillmentStatus.READY, FulfillmentStatus.OUT_FOR_DELIVERY] },
    },
    include: { user: { select: { name: true } } },
    orderBy: { updatedAt: "asc" },
    take: 50,
  });
  return rows.map((o) => ({
    id: o.id,
    orderNumber: o.orderNumber,
    status: o.status as "READY" | "OUT_FOR_DELIVERY",
    address: o.deliveryAddress ?? "",
    customerName: o.guestName ?? o.user?.name ?? "Customer",
    phone: o.guestPhone ?? null,
    totalAmount: o.totalAmount.toString(),
  }));
}

/** Flags an order for admin attention without changing its fulfillment status. */
export async function reportDeliveryIssue(opts: { orderId: string; userId: string; reason: string }) {
  const order = await db.instantOrder.findUnique({ where: { id: opts.orderId } });
  if (!order) throw new Error("Order not found");
  await db.orderStatusHistory.create({
    data: {
      orderId: order.id,
      status: order.status,
      changedByUserId: opts.userId,
      note: `ISSUE: ${opts.reason.slice(0, 300)}`,
    },
  });
  await emit(order.orderNumber, "order.issue");
}

/** Open delivery issues for the admin dashboard. */
export async function listOrdersWithIssues() {
  const rows = await db.orderStatusHistory.findMany({
    where: {
      note: { startsWith: "ISSUE:" },
      order: { status: { in: [FulfillmentStatus.READY, FulfillmentStatus.OUT_FOR_DELIVERY] } },
    },
    include: { order: { select: { orderNumber: true, deliveryAddress: true, guestPhone: true } } },
    orderBy: { timestamp: "desc" },
    take: 20,
  });
  return rows.map((r) => ({
    orderNumber: r.order.orderNumber,
    address: r.order.deliveryAddress,
    phone: r.order.guestPhone,
    note: (r.note ?? "").replace(/^ISSUE:\s*/, ""),
    at: r.timestamp.toISOString(),
  }));
}

/** Headline numbers for the admin overview. Sales = items subtotal of paid, non-cancelled orders. */
export async function getOverviewStats() {
  const start = new Date();
  start.setHours(0, 0, 0, 0);

  const [today, active, byStatus] = await Promise.all([
    db.instantOrder.aggregate({
      where: {
        paymentStatus: PaymentStatus.PAID,
        status: { not: FulfillmentStatus.CANCELLED },
        createdAt: { gte: start },
      },
      _count: true,
      _sum: { totalAmount: true },
    }),
    db.instantOrder.count({
      where: { paymentStatus: PaymentStatus.PAID, status: { in: ACTIVE_STATUSES } },
    }),
    db.instantOrder.groupBy({
      by: ["status"],
      where: { paymentStatus: PaymentStatus.PAID, status: { in: ACTIVE_STATUSES } },
      _count: true,
    }),
  ]);

  return {
    ordersToday: today._count,
    revenueToday: (today._sum.totalAmount ?? 0).toString(),
    activeOrders: active,
    byStatus: Object.fromEntries(byStatus.map((r) => [r.status, r._count])) as Record<string, number>,
  };
}
