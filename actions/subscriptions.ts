"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { auth } from "../auth";
import { db } from "../lib/db";
import { guard, UserFacingError } from "../lib/action-result";
import { FEATURES, isFeatureEnabled } from "../lib/features";
import {
  cancelSubscription,
  pauseSubscription,
  resumeSubscription,
  skipNextDelivery,
  updateSubscriptionDishes,
  resolveReview,
} from "../lib/subscription-lifecycle";
import { activateFromPayment, createPendingSubscription } from "../lib/subscription-service";
import { paidTowardOrderKobo } from "../lib/paystack-amount";

// Every action below returns an ActionResult (see lib/action-result.ts) so readable messages reach the
// customer in production too. Unexpected failures still throw and are logged.

const StartSchema = z.object({
  tierId: z.string().min(1),
  frequencyId: z.string().min(1),
  items: z.array(z.object({ menuItemId: z.string().min(1), quantity: z.number().int().min(1) })).min(1),
  deliveryAddress: z.string().trim().min(5, "Please enter your delivery address"),
  contactPhone: z.string().trim().min(10, "Please enter a valid phone number"),
});

async function requireLiveCustomer() {
  // The feature flag is enforced here, not just in the page, so a gated feature can't be driven directly.
  if (!(await isFeatureEnabled(FEATURES.MEAL_PREP.key))) throw new UserFacingError("Meal plans aren't available yet.");
  const session = await auth();
  if (!session?.user?.id) throw new UserFacingError("Please sign in to subscribe.");
  return session.user;
}

export async function startSubscriptionAction(input: z.infer<typeof StartSchema>) {
  return guard(async () => {
    const user = await requireLiveCustomer();
    const parsed = StartSchema.safeParse(input);
    if (!parsed.success) throw new UserFacingError(parsed.error.issues[0]?.message ?? "Please check your details.");
    const created = await createPendingSubscription({ userId: user.id, ...parsed.data });
    return { ...created, email: user.email ?? undefined };
  });
}

const NOT_CONFIRMED_YET =
  "We couldn't confirm your payment yet. If money left your account, please don't pay again: it usually confirms within a minute. If it doesn't, contact us with your payment reference.";

export async function verifySubscriptionPaymentAction(reference: string) {
  return guard(async () => {
    const user = await requireLiveCustomer();
    const secretKey = process.env.PAYSTACK_SECRET_KEY;
    if (!secretKey) {
      console.error("[verifySubscriptionPaymentAction] PAYSTACK_SECRET_KEY is not configured");
      throw new UserFacingError(NOT_CONFIRMED_YET);
    }

    // Can't reach Paystack: we don't know the outcome, so never imply the payment failed.
    const res = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, {
      headers: { Authorization: `Bearer ${secretKey}` },
      cache: "no-store",
    }).catch(() => null);
    if (!res || !res.ok) throw new UserFacingError(NOT_CONFIRMED_YET);

    const payload = await res.json();
    if (!payload.status || payload.data?.status !== "success") {
      throw new UserFacingError(`Paystack did not report this payment as successful. ${NOT_CONFIRMED_YET}`);
    }

    const cycleId: string | undefined = payload.data?.metadata?.cycleId;
    if (!cycleId) throw new UserFacingError("This payment isn't linked to a meal plan. Please contact us with your payment reference.");

    // A customer may only confirm their own subscription.
    const owner = await db.subscriptionCycle.findUnique({
      where: { id: cycleId },
      select: { subscription: { select: { userId: true } } },
    });
    if (owner?.subscription.userId !== user.id) throw new UserFacingError("This payment doesn't belong to your account.");

    return activateFromPayment({
      cycleId,
      reference: payload.data.reference || reference,
      paidKobo: paidTowardOrderKobo(payload.data),
      authorization: payload.data.authorization,
      email: payload.data.customer?.email,
    });
  });
}

// ── Manage (not behind the feature flag: existing subscribers must always be able to pause or cancel) ──

async function requireUser() {
  const session = await auth();
  if (!session?.user?.id) throw new UserFacingError("Please sign in.");
  return session.user;
}

const done = () => revalidatePath("/subscriptions/manage");

export async function pauseSubscriptionAction(id: string) {
  return guard(async () => {
    const u = await requireUser();
    await pauseSubscription(id, u.id);
    done();
  });
}

export async function resumeSubscriptionAction(id: string) {
  return guard(async () => {
    const u = await requireUser();
    const r = await resumeSubscription(id, u.id);
    done();
    return { nextDeliveryDate: r.nextDeliveryDate.toISOString() };
  });
}

export async function skipNextDeliveryAction(id: string) {
  return guard(async () => {
    const u = await requireUser();
    const r = await skipNextDelivery(id, u.id);
    done();
    return { skippedDate: r.skippedDate.toISOString() };
  });
}

export async function cancelSubscriptionAction(id: string) {
  return guard(async () => {
    const u = await requireUser();
    await cancelSubscription(id, u.id);
    done();
  });
}

export async function updateSubscriptionDishesAction(
  id: string,
  items: { menuItemId: string; quantity: number }[]
) {
  return guard(async () => {
    const u = await requireUser();
    const parsed = z
      .array(z.object({ menuItemId: z.string().min(1), quantity: z.number().int().min(1) }))
      .min(1)
      .safeParse(items);
    if (!parsed.success) throw new UserFacingError("Please choose your dishes again.");
    await updateSubscriptionDishes(id, u.id, parsed.data);
    done();
  });
}

export async function resolveReviewAction(cycleId: string) {
  const session = await auth();
  const role = session?.user?.role;
  if (role !== "ADMIN" && role !== "SYSTEM_ADMIN") throw new Error("Admins only");
  await resolveReview(cycleId);
  revalidatePath("/admin");
}
