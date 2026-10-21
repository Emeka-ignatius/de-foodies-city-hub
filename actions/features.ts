"use server";

import { revalidatePath } from "next/cache";
import { auth } from "../auth";
import { db } from "../lib/db";
import { FEATURE_KEYS, type FeatureKey } from "../lib/features";

/** SYSTEM_ADMIN only. A plain ADMIN can configure meal-prep content but cannot release it. */
export async function setFeatureFlagAction(key: string, enabled: boolean) {
  const session = await auth();
  if (session?.user?.role !== "SYSTEM_ADMIN") {
    throw new Error("Only a system admin can turn features on or off");
  }
  if (!FEATURE_KEYS.includes(key as FeatureKey)) throw new Error("Unknown feature");

  await db.featureFlag.upsert({
    where: { key },
    update: { enabled, updatedById: session.user.id },
    create: { key, enabled, updatedById: session.user.id },
  });

  revalidatePath("/", "layout");
  return { key, enabled };
}

/** Dev/ops convenience: run the recurring billing job now (SYSTEM_ADMIN only). */
export async function runBillingNowAction() {
  const session = await auth();
  if (session?.user?.role !== "SYSTEM_ADMIN") throw new Error("System admins only");
  const { runSubscriptionBilling } = await import("../lib/subscription-billing");
  return runSubscriptionBilling();
}
