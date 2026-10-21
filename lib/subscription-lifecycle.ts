import { db } from "./db";
import { computePlanPrice } from "./meal-plan-pricing";
import { addDays, isChangeLocked, nextOpenDelivery, stepDays } from "./subscription-schedule";

/** What one delivery costs, from the prices frozen when the customer subscribed. */
export function cycleAmountFor(s: {
  mealsPerDelivery: number;
  mealPriceSnapshot: unknown;
  discountPercentSnapshot: unknown;
  deliveryFeeSnapshot: unknown;
}) {
  return computePlanPrice({
    mealsPerWeek: s.mealsPerDelivery,
    weeksCovered: 1,
    pricePerMeal: Number(s.mealPriceSnapshot),
    discountPercent: Number(s.discountPercentSnapshot),
    deliveryFee: Number(s.deliveryFeeSnapshot),
  }).total;
}

export async function getCutoffHours(): Promise<number> {
  const s = await db.mealPlanSettings.findUnique({ where: { id: "default" } });
  return s?.changeCutoffHours ?? 48;
}

async function getOwned(subscriptionId: string, userId: string) {
  const s = await db.subscription.findUnique({ where: { id: subscriptionId } });
  if (!s || s.userId !== userId) throw new Error("Subscription not found");
  return s;
}

export async function pauseSubscription(subscriptionId: string, userId: string) {
  const s = await getOwned(subscriptionId, userId);
  if (s.status !== "ACTIVE") throw new Error("Only an active plan can be paused");
  // Deliveries that are already paid for still arrive; nothing new is charged while paused.
  await db.subscription.update({ where: { id: s.id }, data: { status: "PAUSED" } });
}

export async function resumeSubscription(subscriptionId: string, userId: string, now = new Date()) {
  const s = await getOwned(subscriptionId, userId);
  if (s.status !== "PAUSED") throw new Error("This plan is not paused");

  const cutoff = await getCutoffHours();
  const paidPending = await db.subscriptionCycle.findFirst({
    where: { subscriptionId: s.id, deliveryDate: s.nextDeliveryDate, status: "CHARGED", orderId: null },
  });
  // A delivery that is already paid keeps its date; otherwise jump to the next one still open for changes.
  const next = paidPending ? s.nextDeliveryDate : nextOpenDelivery(s.nextDeliveryDate, s.weeksCoveredSnapshot, now, cutoff);

  await db.$transaction([
    // Unpaid deliveries that fell inside the pause are simply skipped, never charged retroactively.
    db.subscriptionCycle.updateMany({
      where: { subscriptionId: s.id, status: { in: ["SCHEDULED", "FAILED"] }, deliveryDate: { lt: next } },
      data: { status: "SKIPPED", failureReason: "Paused" },
    }),
    db.subscription.update({ where: { id: s.id }, data: { status: "ACTIVE", nextDeliveryDate: next } }),
  ]);
  return { nextDeliveryDate: next };
}

/**
 * Skips the next delivery that can still be changed. If the very next one is already paid or inside the
 * cutoff window, the one after it is skipped instead (the caller is told which date).
 */
export async function skipNextDelivery(subscriptionId: string, userId: string, now = new Date()) {
  const s = await getOwned(subscriptionId, userId);
  if (s.status !== "ACTIVE") throw new Error("Resume your plan before skipping a delivery");

  const cutoff = await getCutoffHours();
  const step = stepDays(s.weeksCoveredSnapshot);
  let date = s.nextDeliveryDate;

  for (let i = 0; i < 60; i++) {
    const cycle = await db.subscriptionCycle.findFirst({ where: { subscriptionId: s.id, deliveryDate: date } });
    const locked = isChangeLocked(date, now, cutoff) || cycle?.status === "CHARGED" || !!cycle?.orderId;
    if (!locked && cycle?.status !== "SKIPPED") break;
    date = addDays(date, step);
  }

  const existing = await db.subscriptionCycle.findFirst({ where: { subscriptionId: s.id, deliveryDate: date } });
  if (existing) {
    await db.subscriptionCycle.update({ where: { id: existing.id }, data: { status: "SKIPPED", failureReason: null } });
  } else {
    await db.subscriptionCycle.create({
      data: { subscriptionId: s.id, deliveryDate: date, status: "SKIPPED", amount: cycleAmountFor(s) },
    });
  }
  return { skippedDate: date };
}

export async function cancelSubscription(subscriptionId: string, userId: string) {
  const s = await getOwned(subscriptionId, userId);
  if (s.status === "CANCELLED") return;
  await db.$transaction([
    db.subscription.update({ where: { id: s.id }, data: { status: "CANCELLED" } }),
    // Unpaid future deliveries vanish; ones already paid for still arrive.
    db.subscriptionCycle.deleteMany({ where: { subscriptionId: s.id, status: { in: ["SCHEDULED", "FAILED"] } } }),
  ]);
}

/** Everything the Manage screen needs, as plain serialisable data. */
export async function getManageView(userId: string) {
  const s = await db.subscription.findFirst({
    where: { userId, status: { in: ["ACTIVE", "PAUSED"] } },
    orderBy: { createdAt: "desc" },
    include: {
      tier: true,
      frequency: true,
      items: { include: { menuItem: { select: { title: true } } } },
      cycles: { where: { deliveryDate: { gte: addDays(new Date(), -1) } }, orderBy: { deliveryDate: "asc" }, take: 4 },
    },
  });
  if (!s) return null;

  const cutoffHours = await getCutoffHours();
  return {
    id: s.id,
    status: s.status as "ACTIVE" | "PAUSED",
    mealsPerDelivery: s.mealsPerDelivery,
    frequencyLabel: s.frequency.label,
    total: cycleAmountFor(s),
    nextDeliveryDate: s.nextDeliveryDate.toISOString(),
    deliveryAddress: s.deliveryAddress,
    cutoffHours,
    items: s.items.map((i) => ({ title: i.menuItem.title, quantity: i.quantity })),
    upcoming: s.cycles.map((c) => ({
      date: c.deliveryDate.toISOString(),
      status: c.status as "SCHEDULED" | "SKIPPED" | "CHARGED" | "FAILED",
    })),
  };
}
