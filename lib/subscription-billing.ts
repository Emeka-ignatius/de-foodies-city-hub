import type { Prisma } from "@prisma/client";
import { db } from "./db";
import { sendSubscriptionChargeFailedEmail } from "./mail";
import { announceOrder } from "./order-service";
import { chargeAuthorization } from "./paystack-server";
import { cycleAmountFor, getCutoffHours } from "./subscription-lifecycle";
import { addDays, MAX_CHARGE_ATTEMPTS, ORDER_LEAD_HOURS, stepDays } from "./subscription-schedule";

const HOUR = 3600_000;
const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export interface BillingSummary {
  ordersCreated: number;
  cyclesCreated: number;
  skipped: number;
  charged: number;
  failed: number;
  errors: string[];
}

/**
 * The recurring engine. Safe to run as often as you like (it is idempotent) but is meant to run
 * about once a day. Each run, in order:
 *   1. turns paid deliveries that are due soon into real orders for the kitchen,
 *   2. skips unpaid deliveries whose day has arrived,
 *   3. makes sure every active plan has its next delivery scheduled,
 *   4. charges saved cards for deliveries that have just passed the change cutoff.
 */
export async function runSubscriptionBilling(now = new Date()): Promise<BillingSummary> {
  const summary: BillingSummary = { ordersCreated: 0, cyclesCreated: 0, skipped: 0, charged: 0, failed: 0, errors: [] };
  const cutoffHours = await getCutoffHours();

  // 1. Orders for paid deliveries (paused/cancelled plans still receive what they already paid for).
  const dueOrders = await db.subscriptionCycle.findMany({
    where: { status: "CHARGED", orderId: null, deliveryDate: { lte: new Date(now.getTime() + ORDER_LEAD_HOURS * HOUR) } },
    include: { subscription: { include: { user: true, items: { include: { menuItem: true } } } } },
  });
  for (const cycle of dueOrders) {
    try {
      const orderNumber = await createOrderForCycle(cycle);
      await announceOrder(orderNumber, "order.paid");
      summary.ordersCreated++;
    } catch (err) {
      summary.errors.push(`order ${cycle.id}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  // 2. Unpaid deliveries whose day has come can no longer be fulfilled.
  const expired = await db.subscriptionCycle.updateMany({
    where: { status: { in: ["SCHEDULED", "FAILED"] }, deliveryDate: { lte: now } },
    data: { status: "SKIPPED", failureReason: "Not paid before delivery day" },
  });
  summary.skipped += expired.count;

  // 3. Keep every active plan's next delivery scheduled; step past ones that are finished.
  const active = await db.subscription.findMany({ where: { status: "ACTIVE" } });
  for (const s of active) {
    try {
      summary.cyclesCreated += await ensureNextCycle(s);
    } catch (err) {
      summary.errors.push(`schedule ${s.id}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  // 4. Charge deliveries that have reached the cutoff.
  const dueCharges = await db.subscriptionCycle.findMany({
    where: {
      status: { in: ["SCHEDULED", "FAILED"] },
      attempts: { lt: MAX_CHARGE_ATTEMPTS },
      deliveryDate: { lte: new Date(now.getTime() + cutoffHours * HOUR) },
      subscription: { status: "ACTIVE" },
    },
    include: { subscription: { include: { user: true } } },
  });
  for (const cycle of dueCharges) {
    try {
      const outcome = await chargeCycle(cycle);
      if (outcome === "charged") summary.charged++;
      else summary.failed++;
    } catch (err) {
      summary.errors.push(`charge ${cycle.id}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  return summary;
}

type CycleForOrder = Prisma.SubscriptionCycleGetPayload<{
  include: { subscription: { include: { user: true; items: { include: { menuItem: true } } } } };
}>;
type CycleForCharge = Prisma.SubscriptionCycleGetPayload<{
  include: { subscription: { include: { user: true } } };
}>;

/** Creates the kitchen order for a paid cycle. Idempotent: the unique link makes a second run fail and roll back. */
async function createOrderForCycle(cycle: CycleForOrder): Promise<string> {
  const s = cycle.subscription;
  const unit = round2(Number(s.mealPriceSnapshot) * (1 - Number(s.discountPercentSnapshot) / 100));
  const orderNumber = `DF-SUB-${Date.now()}-${Math.floor(Math.random() * 1000)}`;

  await db.$transaction(async (tx) => {
    const order = await tx.instantOrder.create({
      data: {
        orderNumber,
        userId: s.userId,
        guestName: s.user.name,
        guestEmail: s.authEmail ?? s.user.email,
        guestPhone: s.contactPhone,
        branchId: s.branchId,
        fulfillmentType: "DELIVERY",
        deliveryAddress: s.deliveryAddress,
        paymentStatus: "PAID",
        status: "CONFIRMED",
        totalAmount: cycle.amount,
        paymentReference: cycle.paymentReference,
        subscriptionCycleId: cycle.id,
      },
    });
    for (const item of s.items) {
      await tx.instantOrderItem.create({
        data: {
          orderId: order.id,
          menuItemId: item.menuItemId,
          itemNameSnapshot: item.menuItem.title,
          unitPriceSnapshot: unit,
          modifiersSnapshotJson: "[]",
          quantity: item.quantity,
        },
      });
    }
    await tx.orderStatusHistory.create({
      data: { orderId: order.id, status: "CONFIRMED", note: "Meal-prep delivery" },
    });
    const linked = await tx.subscriptionCycle.updateMany({
      where: { id: cycle.id, orderId: null },
      data: { orderId: order.id },
    });
    if (linked.count !== 1) throw new Error("Cycle already has an order");
  });

  return orderNumber;
}

async function ensureNextCycle(s: {
  id: string;
  nextDeliveryDate: Date;
  weeksCoveredSnapshot: number;
  mealsPerDelivery: number;
  mealPriceSnapshot: unknown;
  discountPercentSnapshot: unknown;
  deliveryFeeSnapshot: unknown;
}): Promise<number> {
  const step = stepDays(s.weeksCoveredSnapshot);
  let next = s.nextDeliveryDate;
  let created = 0;

  for (let i = 0; i < 60; i++) {
    const cycle = await db.subscriptionCycle.findFirst({ where: { subscriptionId: s.id, deliveryDate: next } });
    if (!cycle) {
      await db.subscriptionCycle.create({
        data: { subscriptionId: s.id, deliveryDate: next, amount: cycleAmountFor(s), status: "SCHEDULED" },
      });
      created++;
      break;
    }
    const finished =
      !!cycle.orderId || cycle.status === "SKIPPED" || (cycle.status === "FAILED" && cycle.attempts >= MAX_CHARGE_ATTEMPTS);
    if (!finished) break;
    next = addDays(next, step);
  }

  if (next.getTime() !== s.nextDeliveryDate.getTime()) {
    await db.subscription.update({ where: { id: s.id }, data: { nextDeliveryDate: next } });
  }
  return created;
}

async function chargeCycle(cycle: CycleForCharge): Promise<"charged" | "failed"> {
  const s = cycle.subscription;
  const email = s.authEmail ?? s.user.email;
  const attempt = cycle.attempts + 1;

  // Claim this attempt first so two overlapping runs can never charge the same cycle twice.
  const claimed = await db.subscriptionCycle.updateMany({
    where: { id: cycle.id, attempts: cycle.attempts, status: { in: ["SCHEDULED", "FAILED"] } },
    data: { attempts: attempt },
  });
  if (claimed.count !== 1) return "failed";

  const fail = async (reason: string, noRetry = false) => {
    await db.subscriptionCycle.update({ where: { id: cycle.id }, data: { status: "FAILED", failureReason: reason } });
    // Email on the first failure and again when we give up, not on every retry.
    const final = noRetry || attempt >= MAX_CHARGE_ATTEMPTS;
    if (attempt === 1 || final) await sendSubscriptionChargeFailedEmail(email, cycle.deliveryDate, final);
    return "failed" as const;
  };

  if (!s.paystackAuthCode) {
    // Nothing to charge: skip straight to the final state.
    await db.subscriptionCycle.update({ where: { id: cycle.id }, data: { attempts: MAX_CHARGE_ATTEMPTS } });
    return fail("No saved card on file", true);
  }

  const result = await chargeAuthorization({
    authorizationCode: s.paystackAuthCode,
    email,
    amountKobo: Math.round(Number(cycle.amount) * 100),
    reference: `SUBCHG-${cycle.id}-${attempt}`,
    metadata: { cycleId: cycle.id, subscriptionId: s.id },
  });

  if (!result.ok) return fail(result.message);

  await db.subscriptionCycle.updateMany({
    where: { id: cycle.id, status: { in: ["SCHEDULED", "FAILED"] } },
    data: { status: "CHARGED", paymentReference: result.reference, failureReason: null },
  });
  return "charged";
}
