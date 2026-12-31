import { FulfillmentStatus, PaymentStatus } from "@prisma/client";
import { db } from "./db";
import { computePayable } from "./pricing";
import { buildCustomers, type OrderFact, type WinBackCustomer } from "./win-back";

const MAX_ORDERS = 5000;

/**
 * Past customers we may message: they ticked the marketing box (on a guest order, or on their account) and have at
 * least one paid order. Orders from anyone who didn't are not even loaded.
 */
export async function listWinBackCustomers(now: Date = new Date()): Promise<WinBackCustomer[]> {
  const orders = await db.instantOrder.findMany({
    where: {
      paymentStatus: PaymentStatus.PAID,
      status: { not: FulfillmentStatus.CANCELLED },
      OR: [{ userId: null, marketingConsent: true }, { user: { is: { marketingConsent: true } } }],
    },
    select: {
      userId: true,
      marketingConsent: true,
      guestName: true,
      guestPhone: true,
      guestEmail: true,
      totalAmount: true,
      fulfillmentType: true,
      deliveryFee: true,
      packFee: true,
      discount: true,
      createdAt: true,
      user: { select: { name: true, email: true, phone: true, marketingConsent: true } },
      items: { select: { itemNameSnapshot: true, quantity: true } },
    },
    orderBy: { createdAt: "desc" },
    take: MAX_ORDERS,
  });

  const facts: OrderFact[] = orders.map((o) => ({
    userId: o.userId,
    orderConsent: o.marketingConsent,
    userConsent: o.user?.marketingConsent ?? false,
    name: o.guestName ?? o.user?.name ?? null,
    phone: o.guestPhone ?? o.user?.phone ?? null,
    email: o.guestEmail ?? o.user?.email ?? null,
    total: Number(computePayable(o.totalAmount.toString(), o.fulfillmentType, o.deliveryFee, o.packFee, o.discount).total),
    at: o.createdAt,
    items: o.items.map((i) => ({ name: i.itemNameSnapshot, quantity: i.quantity })),
  }));
  return buildCustomers(facts, now);
}
