import { FulfillmentStatus, PaymentStatus, Role } from "@prisma/client";
import { db } from "./db";
import { computePayable } from "./pricing";
import { canRoleTransitionStatus } from "./auth-guard";
import { publishOrderEvent } from "./order-events";
import { startOfBusinessDay } from "./branch-availability";
import { chowdeckStatus, courierLabel, courierStepFor, knownPickupPoint, rideMinutes } from "./delivery-pricing";
import { emailOrderAlert, emailOrderConfirmed, emailOrderStatus } from "./order-emails";
import { verifyGuestTrackingToken } from "./guest-access";
import { rewardReferrer } from "./referral-service";
import { cookFrom, prepWindowLeft, prepWindowText } from "./prep-time";
import { whenText } from "./branch-hours";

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
    select: { id: true, totalAmount: true, fulfillmentType: true, deliveryFee: true, packFee: true, discount: true, isPreorder: true, preorderHold: true },
  });
  if (!order) throw new Error(`Order ${opts.orderNumber} not found`);

  if (opts.paidKobo !== undefined) {
    const expected = computePayable(order.totalAmount.toString(), order.fulfillmentType, order.deliveryFee, order.packFee, order.discount).totalKobo;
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

  if (processed === 1) {
    if (order.isPreorder) {
      // A pre-order waits for opening day: number it and tell the owner, but keep it off the kitchen feed until released.
      const { afterPreorderPaid } = await import("./preorder-service");
      await afterPreorderPaid(opts.orderNumber);
    }
    if (!order.preorderHold) await emit(opts.orderNumber, "order.paid");
    await emailOrderConfirmed(order.id); // first paid order gets the "first order" version
    await emailOrderAlert(order.id); // tells the team
  }

  if (processed === 0) {
    // Paid after the order was cancelled: record the money and send it back, so the customer is never left charged for nothing.
    const late = await db.instantOrder.updateMany({
      where: { orderNumber: opts.orderNumber, status: FulfillmentStatus.CANCELLED, paymentStatus: PaymentStatus.PENDING },
      data: { paymentStatus: PaymentStatus.PAID, paymentReference: opts.reference },
    });
    if (late?.count === 1) {
      const { refundLatePayment } = await import("./admin-orders-service");
      await refundLatePayment(opts.orderNumber);
    }
  }
  return { processed };
}

/** Role-guarded status change with audit trail + live broadcast. */
export async function changeOrderStatus(opts: {
  orderId: string;
  to: FulfillmentStatus;
  role: Role;
  userId: string;
  note?: string;
  /** The branch this staff member works at. Leave out (or null) for admins, who work across every branch. */
  staffBranchId?: string | null;
}) {
  const order = await db.instantOrder.findUnique({ where: { id: opts.orderId } });
  if (!order) throw new Error("Order not found");
  if (opts.staffBranchId && order.branchId !== opts.staffBranchId) throw new Error("This order belongs to another branch");
  if (order.paymentStatus !== PaymentStatus.PAID) throw new Error("Order has not been paid");
  // "Out for delivery" only makes sense for delivery orders. Pickup and dine-in go READY -> DELIVERED (collected / served).
  if (opts.to === FulfillmentStatus.OUT_FOR_DELIVERY && order.fulfillmentType !== "DELIVERY") {
    throw new Error("Only delivery orders can be dispatched");
  }
  // A delivery agent only moves deliveries they have taken, so two riders never fight over one order.
  if (opts.role === Role.DELIVERY_AGENT && order.assignedAgentId !== opts.userId) {
    throw new Error("This delivery isn't assigned to you");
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
  await emailOrderStatus(order.id, opts.to);
  if (opts.to === FulfillmentStatus.DELIVERED) await rewardReferrer(order.id);
  return { orderNumber: order.orderNumber, status: opts.to };
}

const ACTIVE_STATUSES = [
  FulfillmentStatus.CONFIRMED,
  FulfillmentStatus.PREPARING,
  FulfillmentStatus.READY,
  FulfillmentStatus.OUT_FOR_DELIVERY,
];

/**
 * The kitchen queue. `branchId` limits it to one branch (staff tied to a branch). Orders scheduled for later are
 * included with their time, so the screen can list them as "coming up" and start their clock when they're due.
 */
export async function listKitchenOrders(branchId: string | null = null) {
  const rows = await db.instantOrder.findMany({
    where: { status: { in: ACTIVE_STATUSES }, paymentStatus: PaymentStatus.PAID, preorderHold: false, ...(branchId ? { branchId } : {}) },
    include: {
      branch: { select: { name: true } },
      items: { select: { quantity: true, itemNameSnapshot: true, modifiersSnapshotJson: true } },
      statusHistory: { where: { status: { in: [FulfillmentStatus.CONFIRMED, FulfillmentStatus.PREPARING] } }, select: { status: true, timestamp: true }, orderBy: { timestamp: "asc" } },
    },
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
    /** What to cook, with the customer's choices */
    items: o.items.map((i) => ({ quantity: i.quantity, name: i.itemNameSnapshot, extras: modNames(i.modifiersSnapshotJson) })),
    /** The customer's clock starts here: payment confirmed, or the scheduled time if later. Cooking clock: Preparing. */
    paidAt: cookFrom(o.statusHistory.find((h) => h.status === FulfillmentStatus.CONFIRMED)?.timestamp ?? o.createdAt, o.scheduledFor).toISOString(),
    /** Cook-later orders: when the kitchen should start */
    scheduledFor: o.scheduledFor?.toISOString() ?? null,
    branchName: o.branch.name,
    preparingAt: o.statusHistory.find((h) => h.status === FulfillmentStatus.PREPARING)?.timestamp.toISOString() ?? null,
  }));
}

function modNames(json: string | null): string[] {
  try {
    const v = JSON.parse(json || "[]");
    return Array.isArray(v) ? v.map((m) => String(m?.name ?? "")).filter(Boolean) : [];
  } catch {
    return [];
  }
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

/** How often the tracking page may ask Chowdeck for news about one order (Chowdeck sends no webhooks). */
const COURIER_CHECK_MS = 45_000;
const STEP_ORDER: FulfillmentStatus[] = [
  FulfillmentStatus.CONFIRMED,
  FulfillmentStatus.PREPARING,
  FulfillmentStatus.READY,
  FulfillmentStatus.OUT_FOR_DELIVERY,
  FulfillmentStatus.DELIVERED,
];

/**
 * Pulls the latest from Chowdeck for a booked delivery and moves our order along with it: rider picked it up →
 * Out for delivery, Chowdeck says delivered → Delivered. Only ever moves forward. Throttled unless `force`.
 * Never throws for Chowdeck problems: tracking keeps working on what we already know.
 */
export async function syncCourier(orderId: string, opts: { force?: boolean } = {}) {
  const o = await db.instantOrder.findUnique({ where: { id: orderId } });
  if (!o?.courierReference || o.status === FulfillmentStatus.CANCELLED || o.status === FulfillmentStatus.DELIVERED) return o;
  if (!opts.force && o.courierCheckedAt && Date.now() - o.courierCheckedAt.getTime() < COURIER_CHECK_MS) return o;

  let news: Awaited<ReturnType<typeof chowdeckStatus>>;
  try {
    news = await chowdeckStatus(o.courierReference);
  } catch (err) {
    await db.instantOrder.update({ where: { id: o.id }, data: { courierCheckedAt: new Date() } });
    if (opts.force) throw err;
    return o;
  }

  await db.instantOrder.update({
    where: { id: o.id },
    data: {
      courierStatus: news.status,
      courierCheckedAt: new Date(),
      ...(news.riderName ? { courierRiderName: news.riderName } : {}),
      ...(news.riderPhone ? { courierRiderPhone: news.riderPhone } : {}),
    },
  });

  const to = courierStepFor(news.status) as FulfillmentStatus | null;
  if (to && o.paymentStatus === PaymentStatus.PAID && STEP_ORDER.indexOf(to) > STEP_ORDER.indexOf(o.status)) {
    const res = await db.instantOrder.updateMany({ where: { id: o.id, status: o.status }, data: { status: to } });
    if (res.count > 0) {
      await db.orderStatusHistory.create({ data: { orderId: o.id, status: to, note: `Chowdeck: ${courierLabel(news.status)}` } });
      await emit(o.orderNumber, "order.status");
      await emailOrderStatus(o.id, to);
      if (to === FulfillmentStatus.DELIVERED) await rewardReferrer(o.id);
    }
  }
  return db.instantOrder.findUnique({ where: { id: o.id } });
}

/**
 * Returns a tracking snapshot only to the order's owner (or staff), or to a guest holding the order's signed link
 * (`guestToken`): guests have no account to sign in to.
 */
export async function getTrackingSnapshot(orderNumber: string, viewer: { id: string; role: Role } | null, guestToken?: string | null) {
  const found = await db.instantOrder.findUnique({ where: { orderNumber }, select: { id: true, userId: true, courierReference: true } });
  if (!found) return null;
  const isOwnerOrStaff = !!viewer && (found.userId === viewer.id || STAFF.includes(viewer.role));
  if (!isOwnerOrStaff && !verifyGuestTrackingToken(orderNumber, guestToken)) return null;
  if (found.courierReference) await syncCourier(found.id);

  const o = await db.instantOrder.findUnique({
    where: { orderNumber },
    include: { items: true, branch: { select: { name: true, latitude: true, longitude: true } } },
  });
  if (!o) return null;

  // Real points for the map, and a delivery estimate from the distance (never a made-up route).
  const kitchen = o.fulfillmentType === "DELIVERY" ? knownPickupPoint(o.branch) : null;
  const customer = o.deliveryLat != null && o.deliveryLng != null ? { lat: o.deliveryLat, lng: o.deliveryLng } : null;
  const ride = kitchen && customer ? rideMinutes(kitchen, customer) : null;
  // Food is cooked after the order, so the promise is 45–60 mins from when it was placed (lib/prep-time.ts).
  // A cook-later order's clock starts at its scheduled time, not when it was paid.
  const cookStart = cookFrom(o.createdAt, o.scheduledFor);
  const waitingToCook = cookStart.getTime() > Date.now() && o.status === FulfillmentStatus.CONFIRMED;
  const left = prepWindowLeft((Date.now() - cookStart.getTime()) / 60000);
  const step = STATUS_TO_STEP[o.status];
  const inKitchen = step === "confirmed" || step === "preparing";

  let pay = computePayable(o.totalAmount.toString(), o.fulfillmentType, o.deliveryFee, o.packFee, o.discount);
  if (o.subscriptionCycleId) {
    // Meal-prep deliveries are priced from the subscription's frozen prices: no menu tax on top.
    const cycle = await db.subscriptionCycle.findUnique({
      where: { id: o.subscriptionCycleId },
      include: { subscription: { select: { deliveryFeeSnapshot: true } } },
    });
    const fee = Number(cycle?.subscription.deliveryFeeSnapshot ?? 0);
    const total = Number(o.totalAmount);
    pay = { subtotal: (total - fee).toFixed(2), discount: "0.00", packFee: "0.00", deliveryFee: fee.toFixed(2), tax: "0.00", total: total.toFixed(2), totalKobo: Math.round(total * 100) };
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
    estimatedMinutesRemaining: left.max,
    /** What is left of the 45–60 mins, e.g. "45–60 mins", "12–27 mins", "almost ready" */
    readyText: prepWindowText((Date.now() - cookStart.getTime()) / 60000),
    /** Cook-later orders not started yet: "Saturday at 10am" */
    scheduledText: waitingToCook ? whenText(cookStart) : undefined,
    /** Kitchen still to finish + the ride, as a range; null when we don't know both points */
    etaMinutes: o.fulfillmentType === "DELIVERY" && ride != null && !waitingToCook ? (inKitchen ? left.min : 0) + ride : null,
    etaMaxMinutes: o.fulfillmentType === "DELIVERY" && ride != null && !waitingToCook ? (inKitchen ? left.max + ride : ride + 10) : null,
    map: o.fulfillmentType === "DELIVERY" ? { kitchen, customer } : null,
    courier: o.courierReference
      ? { label: courierLabel(o.courierStatus), riderName: o.courierRiderName, riderPhone: o.courierRiderPhone }
      : null,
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
    packFee: Number(pay.packFee),
    discount: Number(pay.discount),
    promoCode: o.promoCode ?? undefined,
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

/**
 * The delivery queue for one person. A delivery agent sees deliveries that are ready and not yet taken (to claim)
 * plus the ones they have taken; an admin sees every open delivery and who has it.
 */
export async function listDeliveryOrders(viewer: { id: string; role: string }, branchId: string | null = null) {
  const isAgent = viewer.role === "DELIVERY_AGENT";
  const rows = await db.instantOrder.findMany({
    where: {
      fulfillmentType: "DELIVERY",
      ...(branchId ? { branchId } : {}),
      paymentStatus: PaymentStatus.PAID,
      status: { in: [FulfillmentStatus.READY, FulfillmentStatus.OUT_FOR_DELIVERY] },
      ...(isAgent
        ? { OR: [{ assignedAgentId: viewer.id }, { assignedAgentId: null, status: FulfillmentStatus.READY }] }
        : {}),
    },
    include: { user: { select: { name: true } }, assignedAgent: { select: { name: true } } },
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
    // Admins can act on any delivery; a rider only on the ones they have taken.
    mine: !isAgent || o.assignedAgentId === viewer.id,
    /** Ready, nobody has it yet, and the viewer is a rider who can take it */
    claimable: isAgent && o.assignedAgentId === null,
    assignedTo: o.assignedAgent?.name ?? null,
  }));
}

/** A delivery agent takes a ready delivery. First tap wins; the loser gets a clear message. */
export async function claimDelivery(agentId: string, orderId: string) {
  const res = await db.instantOrder.updateMany({
    where: {
      id: orderId,
      fulfillmentType: "DELIVERY",
      paymentStatus: PaymentStatus.PAID,
      status: FulfillmentStatus.READY,
      assignedAgentId: null,
    },
    data: { assignedAgentId: agentId },
  });
  if (res.count === 0) throw new Error("Someone else already took this delivery");
  const o = await db.instantOrder.findUnique({ where: { id: orderId }, select: { orderNumber: true, status: true } });
  await db.orderStatusHistory.create({
    data: { orderId, status: o?.status ?? FulfillmentStatus.READY, changedByUserId: agentId, note: "Delivery taken by agent" },
  });
  if (o) await emit(o.orderNumber, "order.status");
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

/** Headline numbers for the admin overview. Sales = food on paid, non-cancelled orders, after promo discounts. */
export async function getOverviewStats() {
  // "Today" means today in Lagos, not the server's clock (which is UTC on most hosts).
  const start = startOfBusinessDay();

  const [today, active, byStatus] = await Promise.all([
    db.instantOrder.aggregate({
      where: {
        paymentStatus: PaymentStatus.PAID,
        status: { not: FulfillmentStatus.CANCELLED },
        createdAt: { gte: start },
      },
      _count: true,
      _sum: { totalAmount: true, discount: true },
    }),
    db.instantOrder.count({
      where: { paymentStatus: PaymentStatus.PAID, status: { in: ACTIVE_STATUSES }, preorderHold: false },
    }),
    db.instantOrder.groupBy({
      by: ["status"],
      where: { paymentStatus: PaymentStatus.PAID, status: { in: ACTIVE_STATUSES }, preorderHold: false },
      _count: true,
    }),
  ]);

  return {
    ordersToday: today._count,
    revenueToday: String(Number(today._sum.totalAmount ?? 0) - Number(today._sum.discount ?? 0)),
    activeOrders: active,
    byStatus: Object.fromEntries(byStatus.map((r) => [r.status, r._count])) as Record<string, number>,
  };
}
