import { db } from "./db";
import { UserFacingError } from "./action-result";
import { sendSubscriptionConfirmedEmail } from "./mail";
import { computePlanPrice, nextDeliveryDate } from "./meal-plan-pricing";

export interface StartSubscriptionInput {
  userId: string;
  tierId: string;
  frequencyId: string;
  items: { menuItemId: string; quantity: number }[];
  deliveryAddress: string;
  contactPhone: string;
}

/**
 * Creates a PENDING subscription plus its first cycle. Every number is recomputed here from
 * the admin-configured rows, so nothing the browser sends can change what the customer pays.
 */
export async function createPendingSubscription(input: StartSubscriptionInput) {
  const [tier, freq, settingsRow, branch] = await Promise.all([
    db.mealPlanTier.findUnique({ where: { id: input.tierId } }),
    db.mealPlanFrequency.findUnique({ where: { id: input.frequencyId } }),
    db.mealPlanSettings.findUnique({ where: { id: "default" } }),
    db.branch.findFirst({ where: { isActive: true } }),
  ]);
  if (!tier?.isPublished || !freq?.isPublished) throw new UserFacingError("That plan is no longer available");
  if (!branch) throw new UserFacingError("No branch is currently accepting orders");

  const settings = {
    deliveryFee: Number(settingsRow?.deliveryFee ?? 0),
    deliveryWeekday: settingsRow?.deliveryWeekday ?? 0,
    changeCutoffHours: settingsRow?.changeCutoffHours ?? 48,
  };

  const price = computePlanPrice({
    mealsPerWeek: tier.mealsPerWeek,
    weeksCovered: freq.weeksCovered,
    pricePerMeal: Number(tier.pricePerMeal),
    discountPercent: Number(freq.discountPercent),
    deliveryFee: settings.deliveryFee,
  });

  await validateDishSelection(input.items, price.mealsPerDelivery);

  const deliveryDate = nextDeliveryDate(new Date(), settings.deliveryWeekday, settings.changeCutoffHours);

  const created = await db.$transaction(async (tx) => {
    // An abandoned checkout must not pile up: replace this user's unpaid attempt.
    await tx.subscription.deleteMany({ where: { userId: input.userId, status: "PENDING" } });
    return tx.subscription.create({
      data: {
        userId: input.userId,
        tierId: tier.id,
        frequencyId: freq.id,
        status: "PENDING",
        nextDeliveryDate: deliveryDate,
        branchId: branch.id,
        deliveryAddress: input.deliveryAddress.trim(),
        contactPhone: input.contactPhone.trim(),
        mealPriceSnapshot: tier.pricePerMeal,
        discountPercentSnapshot: freq.discountPercent,
        deliveryFeeSnapshot: settings.deliveryFee,
        mealsPerDelivery: price.mealsPerDelivery,
        weeksCoveredSnapshot: freq.weeksCovered,
        items: { create: input.items.map((i) => ({ menuItemId: i.menuItemId, quantity: i.quantity })) },
        cycles: { create: { deliveryDate, amount: price.total, status: "SCHEDULED" } },
      },
      include: { cycles: true },
    });
  });

  return {
    subscriptionId: created.id,
    cycleId: created.cycles[0].id,
    total: price.total,
    totalKobo: price.totalKobo,
    deliveryDate: deliveryDate.toISOString(),
  };
}

export interface PaymentAuthorization {
  authorization_code?: string;
  reusable?: boolean;
  channel?: string;
}

/**
 * Confirms the first payment. Shared by the webhook and the client-side verify so the result is
 * identical either way. Idempotent: a replay returns processed = 0.
 */
export async function activateFromPayment(opts: {
  cycleId: string;
  reference: string;
  paidKobo: number;
  authorization?: PaymentAuthorization;
  email?: string;
}) {
  const cycle = await db.subscriptionCycle.findUnique({ where: { id: opts.cycleId } });
  if (!cycle) throw new UserFacingError("We couldn't match this payment to a meal plan. Please contact us with your payment reference.");
  if (Math.round(Number(cycle.amount) * 100) !== opts.paidKobo) {
    throw new UserFacingError("Paid amount does not match plan total");
  }

  const reusable = opts.authorization?.reusable && opts.authorization.channel === "card";

  const processed = await db.$transaction(async (tx) => {
    // FAILED is allowed too: a charge that looked failed but later succeeded (webhook) still counts.
    const updated = await tx.subscriptionCycle.updateMany({
      where: { id: cycle.id, status: { in: ["SCHEDULED", "FAILED"] } },
      data: { status: "CHARGED", paymentReference: opts.reference, failureReason: null },
    });
    if (updated.count === 1) {
      // Only a brand-new subscription flips to ACTIVE; a paused or cancelled plan must never be revived by a payment.
      await tx.subscription.updateMany({
        where: { id: cycle.subscriptionId, status: "PENDING" },
        data: { status: "ACTIVE", authEmail: opts.email ?? null },
      });
      // Keep the existing saved card unless this payment brought a new reusable one.
      if (reusable) {
        await tx.subscription.update({
          where: { id: cycle.subscriptionId },
          data: { paystackAuthCode: opts.authorization!.authorization_code },
        });
      }
    }
    if (updated.count === 0 && cycle.status === "SKIPPED" && !cycle.paymentReference) {
      // Money arrived for a delivery we had already skipped (e.g. a charge that looked failed finally settled).
      // Don't lose track of it: flag it so an admin can refund it or arrange the delivery.
      await tx.subscriptionCycle.update({
        where: { id: cycle.id },
        data: {
          paymentReference: opts.reference,
          failureReason: "REVIEW: payment received after this delivery was skipped. Refund it or arrange the delivery.",
        },
      });
    }
    return updated.count;
  });

  if (processed === 1) {
    const sub = await db.subscription.findUnique({
      where: { id: cycle.subscriptionId },
      select: { authEmail: true, user: { select: { email: true } } },
    });
    const to = opts.email ?? sub?.authEmail ?? sub?.user.email;
    // Confirmation is best-effort; a mail outage must never undo a successful payment.
    if (to && cycle.status === "SCHEDULED") await sendSubscriptionConfirmedEmail(to, cycle.deliveryDate).catch(() => false);
  }

  return { processed, subscriptionId: cycle.subscriptionId, savedCard: !!reusable };
}

/**
 * A meal selection is valid when it has unique dishes, whole quantities, adds up to exactly the plan's
 * meal count, and every dish is currently opened up for meal plans by an admin.
 */
export async function validateDishSelection(items: { menuItemId: string; quantity: number }[], mealsPerDelivery: number) {
  const ids = items.map((i) => i.menuItemId);
  if (new Set(ids).size !== ids.length) throw new UserFacingError("Duplicate dishes in selection");
  if (items.some((i) => !Number.isInteger(i.quantity) || i.quantity < 1)) throw new UserFacingError("Invalid quantity");
  const picked = items.reduce((n, i) => n + i.quantity, 0);
  if (picked !== mealsPerDelivery) {
    throw new UserFacingError(`Choose exactly ${mealsPerDelivery} meals (you chose ${picked})`);
  }
  const allowed = await db.mealPrepMenuItem.findMany({
    where: { menuItemId: { in: ids }, menuItem: { isAvailable: true } },
    select: { menuItemId: true },
  });
  if (allowed.length !== ids.length) throw new UserFacingError("One or more dishes are not available for meal plans");
}
