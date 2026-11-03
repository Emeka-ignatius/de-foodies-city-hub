import { db } from "./db";
import { UserFacingError } from "./action-result";
import { computePlanPrice } from "./meal-plan-pricing";
import { addDays, isChangeLocked, nextOpenDelivery, stepDays } from "./subscription-schedule";
import { validateDishSelection } from "./subscription-service";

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
  if (!s || s.userId !== userId) throw new UserFacingError("Subscription not found");
  return s;
}

export async function pauseSubscription(subscriptionId: string, userId: string) {
  const s = await getOwned(subscriptionId, userId);
  if (s.status !== "ACTIVE") throw new UserFacingError("Only an active plan can be paused");
  // Deliveries that are already paid for still arrive; nothing new is charged while paused.
  await db.subscription.update({ where: { id: s.id }, data: { status: "PAUSED" } });
}

export async function resumeSubscription(subscriptionId: string, userId: string, now = new Date()) {
  const s = await getOwned(subscriptionId, userId);
  if (s.status !== "PAUSED") throw new UserFacingError("This plan is not paused");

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
  if (s.status !== "ACTIVE") throw new UserFacingError("Resume your plan before skipping a delivery");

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
  const menu = await db.mealPrepMenuItem.findMany({
    where: { menuItem: { isAvailable: true } },
    orderBy: { sortOrder: "asc" },
    include: { menuItem: { include: { category: true } } },
  });
  const availableIds = new Set(menu.map((m) => m.menuItemId));
  const dishesLocked = await areDishesLocked(s, new Date(), cutoffHours);
  return {
    id: s.id,
    status: s.status as "ACTIVE" | "PAUSED",
    mealsPerDelivery: s.mealsPerDelivery,
    frequencyLabel: s.frequency.label,
    total: cycleAmountFor(s),
    nextDeliveryDate: s.nextDeliveryDate.toISOString(),
    deliveryAddress: s.deliveryAddress,
    cutoffHours,
    items: s.items.map((i) => ({
      menuItemId: i.menuItemId,
      title: i.menuItem.title,
      quantity: i.quantity,
      // A dish the admin has since removed from meal plans: the customer should swap it.
      available: availableIds.has(i.menuItemId),
    })),
    menu: menu.map((m) => ({ id: m.menuItem.id, title: m.menuItem.title, category: m.menuItem.category.title })),
    dishesLocked,
    upcoming: s.cycles.map((c) => ({
      date: c.deliveryDate.toISOString(),
      status: c.status as "SCHEDULED" | "SKIPPED" | "CHARGED" | "FAILED",
    })),
  };
}

/**
 * Dishes feed the order that is built ~24h before delivery, so they can change right up to the cutoff for
 * the next delivery. After that the change would land on a delivery that is already locked in; it reopens
 * once that delivery has been sent to the kitchen and the plan moves on to the following one.
 */
async function areDishesLocked(
  s: { id: string; status: string; nextDeliveryDate: Date },
  now: Date,
  cutoffHours: number
) {
  if (s.status === "ACTIVE") return isChangeLocked(s.nextDeliveryDate, now, cutoffHours);
  // A paused plan only matters if a paid delivery is still waiting to be prepared.
  const paidPending = await db.subscriptionCycle.findFirst({
    where: { subscriptionId: s.id, deliveryDate: s.nextDeliveryDate, status: "CHARGED", orderId: null },
  });
  return !!paidPending && isChangeLocked(s.nextDeliveryDate, now, cutoffHours);
}

export async function updateSubscriptionDishes(
  subscriptionId: string,
  userId: string,
  items: { menuItemId: string; quantity: number }[],
  now = new Date()
) {
  const s = await getOwned(subscriptionId, userId);
  if (s.status !== "ACTIVE" && s.status !== "PAUSED") throw new UserFacingError("This plan can't be changed");

  const cutoff = await getCutoffHours();
  if (await areDishesLocked(s, now, cutoff)) {
    throw new UserFacingError("Your next delivery is already being prepared. You can change your dishes again once it's on its way.");
  }

  await validateDishSelection(items, s.mealsPerDelivery);
  await db.$transaction([
    db.subscriptionItem.deleteMany({ where: { subscriptionId: s.id } }),
    db.subscriptionItem.createMany({
      data: items.map((i) => ({ subscriptionId: s.id, menuItemId: i.menuItemId, quantity: i.quantity })),
    }),
  ]);
}

/** Paid cycles that need a human (e.g. money received after a delivery was skipped). */
export async function listPaymentsNeedingReview() {
  const rows = await db.subscriptionCycle.findMany({
    where: { failureReason: { startsWith: "REVIEW:" } },
    include: { subscription: { include: { user: { select: { email: true, name: true } } } } },
    orderBy: { createdAt: "desc" },
    take: 20,
  });
  return rows.map((r) => ({
    id: r.id,
    customer: r.subscription.user.name ?? r.subscription.user.email,
    email: r.subscription.user.email,
    amount: r.amount.toString(),
    reference: r.paymentReference,
    deliveryDate: r.deliveryDate.toISOString(),
    note: (r.failureReason ?? "").replace(/^REVIEW:\s*/, ""),
  }));
}

export async function resolveReview(cycleId: string) {
  await db.subscriptionCycle.updateMany({
    where: { id: cycleId, failureReason: { startsWith: "REVIEW:" } },
    data: { failureReason: "Resolved by admin" },
  });
}
