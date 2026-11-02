"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { auth } from "../auth";
import { db } from "../lib/db";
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

const StartSchema = z.object({
  tierId: z.string().min(1),
  frequencyId: z.string().min(1),
  items: z.array(z.object({ menuItemId: z.string().min(1), quantity: z.number().int().min(1) })).min(1),
  deliveryAddress: z.string().min(5, "Please enter your delivery address"),
  contactPhone: z.string().min(10, "Please enter a valid phone number"),
});

async function requireLiveCustomer() {
  // The feature flag is enforced here, not just in the page, so a gated feature can't be driven directly.
  if (!(await isFeatureEnabled(FEATURES.MEAL_PREP.key))) throw new Error("Meal plans are not available yet");
  const session = await auth();
  if (!session?.user?.id) throw new Error("Please sign in to subscribe");
  return session.user;
}

export async function startSubscriptionAction(input: z.infer<typeof StartSchema>) {
  const user = await requireLiveCustomer();
  const d = StartSchema.parse(input);
  const created = await createPendingSubscription({ userId: user.id, ...d });
  return { ...created, email: user.email ?? undefined };
}

export async function verifySubscriptionPaymentAction(reference: string) {
  const user = await requireLiveCustomer();
  const secretKey = process.env.PAYSTACK_SECRET_KEY;
  if (!secretKey) throw new Error("Paystack secret key is not configured");

  const res = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, {
    headers: { Authorization: `Bearer ${secretKey}` },
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Paystack verification request failed: ${res.statusText}`);

  const payload = await res.json();
  if (!payload.status || payload.data?.status !== "success") {
    throw new Error(payload.message || "Payment verification failed or transaction not successful");
  }

  const cycleId: string | undefined = payload.data?.metadata?.cycleId;
  if (!cycleId) throw new Error("This payment is not linked to a meal plan");

  // A customer may only confirm their own subscription.
  const owner = await db.subscriptionCycle.findUnique({
    where: { id: cycleId },
    select: { subscription: { select: { userId: true } } },
  });
  if (owner?.subscription.userId !== user.id) throw new Error("This payment does not belong to your account");

  return activateFromPayment({
    cycleId,
    reference: payload.data.reference || reference,
    paidKobo: payload.data.amount,
    authorization: payload.data.authorization,
    email: payload.data.customer?.email,
  });
}

// ── Manage (not behind the feature flag: existing subscribers must always be able to pause or cancel) ──

async function requireUser() {
  const session = await auth();
  if (!session?.user?.id) throw new Error("Please sign in");
  return session.user;
}

const done = () => revalidatePath("/subscriptions/manage");

export async function pauseSubscriptionAction(id: string) {
  const u = await requireUser();
  await pauseSubscription(id, u.id);
  done();
}

export async function resumeSubscriptionAction(id: string) {
  const u = await requireUser();
  const r = await resumeSubscription(id, u.id);
  done();
  return { nextDeliveryDate: r.nextDeliveryDate.toISOString() };
}

export async function skipNextDeliveryAction(id: string) {
  const u = await requireUser();
  const r = await skipNextDelivery(id, u.id);
  done();
  return { skippedDate: r.skippedDate.toISOString() };
}

export async function cancelSubscriptionAction(id: string) {
  const u = await requireUser();
  await cancelSubscription(id, u.id);
  done();
}

export async function updateSubscriptionDishesAction(
  id: string,
  items: { menuItemId: string; quantity: number }[]
) {
  const u = await requireUser();
  const parsed = z
    .array(z.object({ menuItemId: z.string().min(1), quantity: z.number().int().min(1) }))
    .min(1)
    .parse(items);
  await updateSubscriptionDishes(id, u.id, parsed);
  done();
}

export async function resolveReviewAction(cycleId: string) {
  const session = await auth();
  const role = session?.user?.role;
  if (role !== "ADMIN" && role !== "SYSTEM_ADMIN") throw new Error("Admins only");
  await resolveReview(cycleId);
  revalidatePath("/admin");
}
