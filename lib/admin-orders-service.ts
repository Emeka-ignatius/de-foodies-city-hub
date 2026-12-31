import { FulfillmentStatus, PaymentStatus, Prisma } from "@prisma/client";
import { db } from "./db";
import { UserFacingError } from "./action-result";
import { announceOrder, changeOrderStatus, syncCourier } from "./order-service";
import { cookFrom } from "./prep-time";
import { refundTransaction } from "./paystack-server";
import { emailOrderCancelled } from "./order-emails";
import { startOfBusinessDay } from "./branch-availability";
import { AddressLookupError, bookChowdeck, courierLabel, CourierError, deliveryChoices, geocodeAddress } from "./delivery-pricing";
import { businessFacts } from "./seo";
import { sourceLabel } from "./attribution";
import { trackingPath } from "./guest-access";
import { appUrl } from "./mail";
import { computePayable } from "./pricing";
import { referralOfferForOrder, type ReferralOffer } from "./referral-service";

const PAGE_SIZE = 25;

/** Paid orders that are still on their way to the customer. */
const LIVE_STATUSES = [FulfillmentStatus.CONFIRMED, FulfillmentStatus.PREPARING, FulfillmentStatus.READY, FulfillmentStatus.OUT_FOR_DELIVERY];

export const ORDER_STATUSES = ["AWAITING_PAYMENT", "CONFIRMED", "PREPARING", "READY", "OUT_FOR_DELIVERY", "DELIVERED", "CANCELLED"] as const;
export const FULFILLMENT_TYPES = ["DELIVERY", "PICKUP", "DINE_IN"] as const;

/**
 * "Running long": the order has sat in a step longer than it should.
 * Kitchen steps are judged against the dishes' own prep time (+15 min of slack), the rest against fixed limits.
 */
export function isRunningLong(
  status: string,
  paidAt: Date,
  stageSince: Date,
  maxPrepMinutes: number,
  now: Date = new Date()
): boolean {
  const mins = (from: Date) => (now.getTime() - from.getTime()) / 60_000;
  switch (status) {
    case "CONFIRMED":
    case "PREPARING":
      return mins(paidAt) > maxPrepMinutes + 15;
    case "READY":
      return mins(stageSince) > 30;
    case "OUT_FOR_DELIVERY":
      return mins(stageSince) > 75;
    default:
      return false;
  }
}

export interface AdminOrderFilters {
  status?: string;
  type?: string;
  q?: string;
  /** only orders that are running long / need a refund */
  attention?: "long" | "refund";
  /** only live orders where checkout started but nothing was paid (for the "Still want it?" follow-up) */
  unpaid?: boolean;
  /** the orders behind an Overview card: today's sales, or what is in progress right now */
  view?: "today" | "active";
  page?: number;
  /** One branch's orders only */
  branch?: string;
}

export async function listAdminOrders(filters: AdminOrderFilters = {}, now: Date = new Date()) {
  const where: Prisma.InstantOrderWhereInput = {};
  if (filters.branch) where.branchId = filters.branch;
  if (filters.status && (ORDER_STATUSES as readonly string[]).includes(filters.status)) where.status = filters.status as FulfillmentStatus;
  if (filters.type && (FULFILLMENT_TYPES as readonly string[]).includes(filters.type)) where.fulfillmentType = filters.type as never;
  if (filters.attention === "refund") {
    where.status = FulfillmentStatus.CANCELLED;
    where.paymentStatus = PaymentStatus.PAID;
  }
  if (filters.unpaid) {
    where.paymentStatus = PaymentStatus.PENDING;
    where.status = FulfillmentStatus.AWAITING_PAYMENT;
    where.isPreorder = false; // pre-orders have their own chase on the Pre-orders page
  }
  // These two must match what getOverviewStats counts, so a card's number equals the list it opens.
  if (filters.view === "today") {
    where.paymentStatus = PaymentStatus.PAID;
    where.status ??= { not: FulfillmentStatus.CANCELLED };
    where.createdAt = { gte: startOfBusinessDay(now) };
  } else if (filters.view === "active") {
    where.paymentStatus = PaymentStatus.PAID;
    where.status ??= { in: LIVE_STATUSES };
    where.preorderHold = false;
  }
  const q = filters.q?.trim();
  if (q) {
    where.OR = [
      { orderNumber: { contains: q, mode: "insensitive" } },
      { guestName: { contains: q, mode: "insensitive" } },
      { guestPhone: { contains: q } },
      { guestEmail: { contains: q, mode: "insensitive" } },
      { user: { is: { OR: [{ name: { contains: q, mode: "insensitive" } }, { email: { contains: q, mode: "insensitive" } }] } } },
    ];
  }

  const page = Math.max(1, Math.floor(filters.page ?? 1));
  const include = {
    branch: { select: { name: true } },
    user: { select: { name: true, email: true, phone: true } },
    assignedAgent: { select: { name: true } },
    items: { include: { menuItem: { select: { prepTimeMinutes: true } } } },
    statusHistory: { orderBy: { timestamp: "asc" as const }, include: { changedByUser: { select: { name: true } } } },
  };

  // "Running long" depends on prep times, so that filter is applied after loading the live (non-final) orders.
  if (filters.attention === "long") {
    const live = await db.instantOrder.findMany({
      where: { ...where, status: { in: LIVE_STATUSES }, paymentStatus: PaymentStatus.PAID },
      include,
      orderBy: { createdAt: "asc" },
      take: 200,
    });
    const rows = await withReferrals(live.map((o) => toRow(o, now)).filter((r) => r.runningLong));
    return { rows, total: rows.length, page: 1, pageSize: rows.length || PAGE_SIZE, pages: 1 };
  }

  const [total, orders] = await Promise.all([
    db.instantOrder.count({ where }),
    db.instantOrder.findMany({ where, include, orderBy: { createdAt: "desc" }, skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE }),
  ]);
  return { rows: await withReferrals(orders.map((o) => toRow(o, now))), total, page, pageSize: PAGE_SIZE, pages: Math.max(1, Math.ceil(total / PAGE_SIZE)) };
}

type OrderWithDetail = Prisma.InstantOrderGetPayload<{
  include: {
    branch: { select: { name: true } };
    user: { select: { name: true; email: true; phone: true } };
    assignedAgent: { select: { name: true } };
    items: { include: { menuItem: { select: { prepTimeMinutes: true } } } };
    statusHistory: { include: { changedByUser: { select: { name: true } } } };
  };
}>;

function parseMods(json: string): { name: string; priceDelta: string }[] {
  try {
    const v = JSON.parse(json);
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

function toRow(o: OrderWithDetail, now: Date) {
  const paidEntry = o.statusHistory.find((h) => h.status === "CONFIRMED");
  const lastChange = o.statusHistory[o.statusHistory.length - 1];
  const maxPrep = Math.max(20, ...o.items.map((i) => i.menuItem.prepTimeMinutes));
  const cancelledPaid = o.status === "CANCELLED" && o.paymentStatus === "PAID";
  return {
    id: o.id,
    orderNumber: o.orderNumber,
    status: o.status as string,
    paymentStatus: o.paymentStatus as string,
    fulfillmentType: o.fulfillmentType as string,
    totalAmount: Number(o.totalAmount),
    createdAt: o.createdAt.toISOString(),
    customerName: o.guestName ?? o.user?.name ?? "Customer",
    customerEmail: o.guestEmail ?? o.user?.email ?? null,
    customerPhone: o.guestPhone ?? o.user?.phone ?? null,
    /** Ordered without an account (the details above are what they typed at checkout) */
    isGuest: !o.userId,
    /** Ticked "Send me deals by WhatsApp or email" at checkout. Only message people for whom this is true. */
    marketingConsent: o.marketingConsent,
    address: o.deliveryAddress,
    deliveryFee: o.fulfillmentType === "DELIVERY" ? (o.deliveryFee != null ? Number(o.deliveryFee) : null) : null,
    onMap: o.deliveryLat != null && o.deliveryLng != null,
    courierReference: o.courierReference,
    courierStatus: o.courierStatus,
    /** "chowdeck" | "own" | null: who the customer chose at checkout */
    deliveryCourier: o.deliveryCourier,
    discount: o.discount != null ? Number(o.discount) : 0,
    promoCode: o.promoCode,
    /** "Instagram · december-jollof"; null on orders from before tracking */
    source: o.trafficSource ? [sourceLabel(o.trafficSource), o.trafficCampaign].filter(Boolean).join(" · ") : null,
    /** The customer's tracking page (a guest's link carries its signature), for messages to them */
    /** What the customer paid: food after discount, packs, delivery and VAT */
    paidTotal: Number(computePayable(o.totalAmount.toString(), o.fulfillmentType, o.deliveryFee, o.packFee, o.discount).total),
    trackUrl: `${appUrl()}${trackingPath(o.orderNumber, { guest: !o.userId })}`,
    riderName: o.courierRiderName ?? o.assignedAgent?.name ?? null,
    riderPhone: o.courierRiderPhone ?? null,
    paidAt: paidEntry?.timestamp.toISOString() ?? null,
    tableNumber: o.tableNumber,
    assignedAgentId: o.assignedAgentId,
    assignedAgentName: o.assignedAgent?.name ?? null,
    runningLong: o.paymentStatus === "PAID" && isRunningLong(o.status, cookFrom(paidEntry?.timestamp ?? o.createdAt, o.scheduledFor), lastChange?.timestamp ?? o.updatedAt, maxPrep, now),
    branchName: o.branch.name,
    /** The customer asked for it to be cooked later (ISO); null = straight away */
    scheduledFor: o.scheduledFor?.toISOString() ?? null,
    needsRefund: cancelledPaid,
    items: o.items.map((i) => ({
      name: i.itemNameSnapshot,
      quantity: i.quantity,
      unitPrice: Number(i.unitPriceSnapshot),
      modifiers: parseMods(i.modifiersSnapshotJson).map((m) => m.name),
    })),
    history: o.statusHistory.map((h) => ({ status: h.status as string, note: h.note, by: h.changedByUser?.name ?? null, at: h.timestamp.toISOString() })),
  };
}
export type AdminOrderRow = ReturnType<typeof toRow> & { referral?: ReferralOffer | null };

/** The last WhatsApp message (on the way / ready to collect) carries the customer's referral code. */
const lastMessageStep = (r: { status: string; fulfillmentType: string; paymentStatus: string }) =>
  r.paymentStatus === "PAID" && (r.status === "OUT_FOR_DELIVERY" || (r.status === "READY" && r.fulfillmentType === "PICKUP"));

/**
 * Adds the customer's referral offer to orders at their last step. Only those: looking it up creates the customer's
 * code, and that should happen for people whose food has arrived, not for everyone in the list.
 */
async function withReferrals(rows: ReturnType<typeof toRow>[]): Promise<AdminOrderRow[]> {
  return Promise.all(rows.map(async (r) => (lastMessageStep(r) ? { ...r, referral: await referralOfferForOrder(r.orderNumber) } : r)));
}

// ───────────────────────── actions on an order ─────────────────────────

interface Actor { id: string; role: string }

// ───────────────────────── Chowdeck ─────────────────────────

/**
 * Places an older order's typed address on the map (one Google lookup) so a rider can be booked for it.
 * Orders placed with the address search already have their point. Returns where Google put it, to check.
 */
export async function locateOrderAddress(orderId: string) {
  const o = await db.instantOrder.findUnique({ where: { id: orderId } });
  if (!o || o.fulfillmentType !== "DELIVERY" || !o.deliveryAddress) throw new UserFacingError("This order has no delivery address.");
  const q = [o.deliveryAddress, o.deliveryArea].filter(Boolean).join(", ");
  let found;
  try {
    found = await geocodeAddress(q, { city: businessFacts().city });
  } catch (err) {
    throw new UserFacingError(err instanceof AddressLookupError ? err.message : "Couldn't look up the address.");
  }
  const p = found[0];
  await db.instantOrder.update({ where: { id: o.id }, data: { deliveryLat: p.lat, deliveryLng: p.lng } });
  return { label: p.label, others: found.length - 1, quote: await quoteFor(o.id, p, o.branchId, Number(o.totalAmount)) };
}

export interface OrderDeliveryQuote {
  /** Where the address sits on the map (Google's wording), when we just looked it up */
  label: string | null;
  /** Rough road distance from the kitchen */
  km: number | null;
  /** What Chowdeck would charge us right now, or null if they didn't answer */
  chowdeck: number | null;
  /** Our rider's band for this distance, or null if it's past our rider's range */
  own: number | null;
  /** What the customer paid for delivery (null = the standard fee, on older orders) */
  paid: number | null;
  checkedAt: string;
}

async function quoteFor(orderId: string, point: { lat: number; lng: number; label?: string }, branchId: string, totalNaira: number): Promise<OrderDeliveryQuote> {
  const o = await db.instantOrder.findUnique({ where: { id: orderId }, select: { deliveryFee: true } });
  const { choices, km } = await deliveryChoices(point, { branchId, orderKobo: Math.round(totalNaira * 100) }).catch(() => ({ choices: [], km: null }));
  return {
    label: point.label ?? null,
    km,
    chowdeck: choices.find((c) => c.id === "chowdeck")?.feeNaira ?? null,
    own: choices.find((c) => c.id === "own")?.feeNaira ?? null,
    paid: o?.deliveryFee != null ? Number(o.deliveryFee) : null,
    checkedAt: new Date().toISOString(),
  };
}

/** Today's prices for an order already on the map: what a Chowdeck ride costs now, and our rider's band. */
export async function quoteOrderDelivery(orderId: string): Promise<OrderDeliveryQuote> {
  const o = await db.instantOrder.findUnique({ where: { id: orderId }, select: { id: true, fulfillmentType: true, deliveryLat: true, deliveryLng: true, branchId: true, totalAmount: true } });
  if (!o || o.fulfillmentType !== "DELIVERY") throw new UserFacingError("This isn't a delivery order.");
  if (o.deliveryLat == null || o.deliveryLng == null) throw new UserFacingError("Find this address on the map first.");
  return quoteFor(o.id, { lat: o.deliveryLat, lng: o.deliveryLng }, o.branchId, Number(o.totalAmount));
}

/** Books a Chowdeck rider for a paid delivery order (once). */
export async function bookCourier(actor: Actor, orderId: string) {
  const o = await db.instantOrder.findUnique({ where: { id: orderId }, include: { user: { select: { name: true, email: true, phone: true } } } });
  if (!o || o.fulfillmentType !== "DELIVERY") throw new UserFacingError("Only delivery orders can be sent with Chowdeck.");
  if (o.paymentStatus !== PaymentStatus.PAID) throw new UserFacingError("This order hasn't been paid.");
  if (o.status === FulfillmentStatus.CANCELLED || o.status === FulfillmentStatus.DELIVERED) throw new UserFacingError("This order is already finished.");
  if (o.courierReference) throw new UserFacingError(`A Chowdeck rider is already booked (${o.courierReference}).`);
  if (o.deliveryLat == null || o.deliveryLng == null) throw new UserFacingError("Find this address on the map first.");
  const phone = o.guestPhone ?? o.user?.phone;
  if (!phone) throw new UserFacingError("This order has no customer phone number for the rider.");

  let booked;
  try {
    booked = await bookChowdeck({
      orderNumber: o.orderNumber,
      branchId: o.branchId,
      lat: o.deliveryLat,
      lng: o.deliveryLng,
      address: [o.deliveryAddress, o.deliveryArea].filter(Boolean).join(", "),
      customerName: o.guestName ?? o.user?.name ?? "Customer",
      customerPhone: phone,
      customerEmail: o.guestEmail ?? o.user?.email,
      orderKobo: Math.round(Number(o.totalAmount) * 100),
      // After a cancelled ride Chowdeck may still hold the order number, so a rebook gets a fresh reference.
      reference: o.courierStatus === "cancelled" ? `${o.orderNumber}-R${Date.now().toString(36).slice(-4).toUpperCase()}` : undefined,
    });
  } catch (err) {
    throw new UserFacingError(err instanceof CourierError ? err.message : "Couldn't book the rider. Please try again.");
  }
  await db.instantOrder.update({
    where: { id: o.id },
    data: { courierReference: booked.reference, courierStatus: booked.status, courierBookedAt: new Date() },
  });
  console.info(`[delivery] ${actor.id} booked Chowdeck ${booked.reference} for ${o.orderNumber} at ₦${booked.priceNaira}`);
  return { message: `Chowdeck rider booked (${booked.reference}). Chowdeck charged ₦${booked.priceNaira.toLocaleString("en-NG")}.` };
}

/** Asks Chowdeck where a booked delivery is up to, saves it, and moves the order along if the rider has. */
/**
 * Chowdeck's API can't cancel a ride: staff cancel it with Chowdeck support, then press this so the order is free
 * to be sent again (with our rider, or a new Chowdeck booking).
 */
export async function releaseCourier(actor: Actor, orderId: string) {
  const o = await db.instantOrder.findUnique({ where: { id: orderId }, select: { id: true, orderNumber: true, courierReference: true } });
  if (!o?.courierReference) throw new UserFacingError("No Chowdeck rider is booked for this order.");
  await db.instantOrder.update({
    where: { id: o.id },
    data: { courierReference: null, courierStatus: "cancelled", courierRiderName: null, courierRiderPhone: null, courierCheckedAt: null },
  });
  console.info(`[delivery] ${actor.id} cleared Chowdeck booking ${o.courierReference} on ${o.orderNumber} (cancelled with Chowdeck)`);
  return { message: `Chowdeck booking ${o.courierReference} cleared. You can now send it with your rider or book Chowdeck again.` };
}

export async function refreshCourier(orderId: string) {
  const o = await db.instantOrder.findUnique({ where: { id: orderId }, select: { id: true, courierReference: true } });
  if (!o?.courierReference) throw new UserFacingError("No Chowdeck rider is booked for this order.");
  let s;
  try {
    s = await syncCourier(o.id, { force: true });
  } catch (err) {
    throw new UserFacingError(err instanceof CourierError ? err.message : "Couldn't reach Chowdeck.");
  }
  const rider = [s?.courierRiderName, s?.courierRiderPhone].filter(Boolean).join(" · ");
  return { message: `Chowdeck: ${courierLabel(s?.courierStatus) ?? "no news yet"}${rider ? ` · rider ${rider}` : ""}` };
}

/** Moves a PAID order to any step (admin override). Unpaid orders can only be cancelled; payment confirmation is the webhook's job. */
export async function adminSetStatus(actor: Actor, orderId: string, to: string, note?: string) {
  if (!(ORDER_STATUSES as readonly string[]).includes(to)) throw new UserFacingError("Choose a valid status.");
  if (to === "CANCELLED") throw new UserFacingError("Use Cancel order so the customer can be refunded.");
  if (to === "AWAITING_PAYMENT") throw new UserFacingError("An order can't go back to awaiting payment.");
  try {
    return await changeOrderStatus({ orderId, to: to as FulfillmentStatus, role: actor.role as never, userId: actor.id, note: note?.trim() || `Set by admin` });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg.includes("not been paid")) throw new UserFacingError("That order hasn't been paid, so it can only be cancelled.");
    if (msg.includes("Only delivery orders")) throw new UserFacingError("Only delivery orders can be sent out for delivery.");
    if (msg.includes("updated by someone else")) throw new UserFacingError("Someone else just changed this order. Refresh and try again.");
    throw err;
  }
}

async function tryRefund(order: { id: string; orderNumber: string; paymentReference: string | null }, actor: Actor | null) {
  if (!order.paymentReference) {
    await db.orderStatusHistory.create({
      data: { orderId: order.id, status: "CANCELLED", changedByUserId: actor?.id, note: "REFUND NEEDED: no payment reference on file, refund it from the Paystack dashboard" },
    });
    return { refunded: false, message: "There's no payment reference on this order. Refund it from the Paystack dashboard." };
  }
  const r = await refundTransaction(order.paymentReference, `Order ${order.orderNumber} cancelled`);
  if (r.outcome === "accepted") {
    await db.$transaction([
      db.instantOrder.update({ where: { id: order.id }, data: { paymentStatus: PaymentStatus.REFUNDED } }),
      db.orderStatusHistory.create({ data: { orderId: order.id, status: "CANCELLED", changedByUserId: actor?.id, note: "Refund sent to Paystack" } }),
    ]);
    return { refunded: true, message: "Refund requested. It reaches the customer in a few days." };
  }
  await db.orderStatusHistory.create({
    data: { orderId: order.id, status: "CANCELLED", changedByUserId: actor?.id, note: `REFUND NEEDED: ${r.message}`.slice(0, 300) },
  });
  return { refunded: false, message: `The refund didn't go through (${r.message}). You can retry it from the Orders list.` };
}

/** Cancels an order. If it was paid, also refunds it through Paystack (and tells the customer). */
export async function cancelOrder(actor: Actor, orderId: string, reason: string) {
  const why = reason.trim();
  if (why.length < 3) throw new UserFacingError("Please give a short reason for cancelling.");
  const order = await db.instantOrder.findUnique({ where: { id: orderId }, include: { user: { select: { email: true } } } });
  if (!order) throw new UserFacingError("Order not found.");
  if (order.status === "CANCELLED") throw new UserFacingError("That order is already cancelled.");
  if (order.status === "DELIVERED") throw new UserFacingError("A delivered order can't be cancelled. Refund it from the Paystack dashboard if needed.");

  const res = await db.instantOrder.updateMany({ where: { id: order.id, status: order.status }, data: { status: FulfillmentStatus.CANCELLED } });
  if (res.count === 0) throw new UserFacingError("Someone else just changed this order. Refresh and try again.");
  await db.orderStatusHistory.create({
    data: { orderId: order.id, status: FulfillmentStatus.CANCELLED, changedByUserId: actor.id, note: `Cancelled: ${why.slice(0, 200)}` },
  });

  const paid = order.paymentStatus === PaymentStatus.PAID;
  const refund = paid ? await tryRefund(order, actor) : { refunded: false, message: "Cancelled. The customer hadn't paid, so nothing to refund." };

  if (paid) await emailOrderCancelled(order.id, refund.refunded ? "started" : "pending");
  await announceOrder(order.orderNumber, "order.status");
  return { ...refund, paid };
}

/**
 * A customer paid for an order that was already cancelled (e.g. they left the payment window open).
 * The money has arrived, so record it and send it straight back.
 */
export async function refundLatePayment(orderNumber: string) {
  const order = await db.instantOrder.findUnique({ where: { orderNumber } });
  if (!order) return;
  await db.orderStatusHistory.create({ data: { orderId: order.id, status: "CANCELLED", note: "Payment arrived after the order was cancelled" } });
  const r = await tryRefund(order, null);
  await emailOrderCancelled(order.id, r.refunded ? "started" : "pending");
}

/** Retry a refund that failed earlier (order is cancelled but still marked paid). */
export async function retryRefund(actor: Actor, orderId: string) {
  const order = await db.instantOrder.findUnique({ where: { id: orderId } });
  if (!order) throw new UserFacingError("Order not found.");
  if (order.status !== "CANCELLED" || order.paymentStatus !== PaymentStatus.PAID) throw new UserFacingError("This order doesn't need a refund.");
  const r = await tryRefund(order, actor);
  if (r.refunded) await emailOrderCancelled(order.id, "started"); // the customer was told it was pending
  return r;
}

/** Active delivery agents, for the "assign to" box. */
export async function listDeliveryAgents() {
  const rows = await db.user.findMany({
    where: { role: "DELIVERY_AGENT", isActive: true },
    orderBy: { name: "asc" },
    select: { id: true, name: true, email: true },
  });
  return rows.map((r) => ({ id: r.id, name: r.name || r.email }));
}

/** Gives a delivery to a specific rider (or takes it back with agentId = null). */
export async function assignDelivery(actor: Actor, orderId: string, agentId: string | null) {
  const order = await db.instantOrder.findUnique({ where: { id: orderId } });
  if (!order) throw new UserFacingError("Order not found.");
  if (order.fulfillmentType !== "DELIVERY") throw new UserFacingError("Only delivery orders have a rider.");
  if (order.status === "DELIVERED" || order.status === "CANCELLED") throw new UserFacingError("That order is already finished.");

  let who = "nobody";
  if (agentId) {
    const agent = await db.user.findUnique({ where: { id: agentId }, select: { name: true, email: true, role: true, isActive: true } });
    if (!agent || agent.role !== "DELIVERY_AGENT" || !agent.isActive) throw new UserFacingError("Choose an active delivery agent.");
    who = agent.name || agent.email;
  }
  await db.instantOrder.update({ where: { id: orderId }, data: { assignedAgentId: agentId } });
  await db.orderStatusHistory.create({
    data: { orderId, status: order.status, changedByUserId: actor.id, note: agentId ? `Assigned to ${who}` : "Rider removed" },
  });
  await announceOrder(order.orderNumber, "order.status");
}

/** Counts for the Overview: things an admin should look at. */
export async function getAttentionCounts(now: Date = new Date(), branch?: string) {
  const [needsRefund, live] = await Promise.all([
    db.instantOrder.count({ where: { status: FulfillmentStatus.CANCELLED, paymentStatus: PaymentStatus.PAID, ...(branch ? { branchId: branch } : {}) } }),
    listAdminOrders({ attention: "long", branch }, now),
  ]);
  return { needsRefund, runningLong: live.total };
}
