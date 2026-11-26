import { db } from "./db";

/** Every gateable feature. Add new keys here; SYSTEM_ADMIN toggles them at /admin/features. */
export const FEATURES = {
  MEAL_PREP: { key: "meal_prep", label: "Meal-Prep Subscriptions", description: "Weekly / monthly meal plans. While off, visitors see a Coming Soon page and no one can subscribe." },
  PICKUP: { key: "pickup", label: "Pickup orders", description: "Let customers collect orders from a branch. Turn on once you have a physical space." },
  DINE_IN: { key: "dine_in", label: "Dine-in orders", description: "Let customers order to a table. Turn on once you have a physical space and have added tables." },
} as const;

export type FeatureKey = (typeof FEATURES)[keyof typeof FEATURES]["key"];

export const FEATURE_KEYS = Object.values(FEATURES).map((f) => f.key) as FeatureKey[];

/** Missing row, or any DB error, means OFF: a gated feature must never leak by accident. */
export async function isFeatureEnabled(key: FeatureKey): Promise<boolean> {
  try {
    const row = await db.featureFlag.findUnique({ where: { key } });
    return row?.enabled ?? false;
  } catch {
    return false;
  }
}

export type FulfillmentKind = "DELIVERY" | "PICKUP" | "DINE_IN";

/** Delivery is always on. Pickup and dine-in need a physical space, so they stay off until a system admin enables them. */
export async function getEnabledFulfillmentTypes(): Promise<FulfillmentKind[]> {
  const [pickup, dineIn] = await Promise.all([isFeatureEnabled("pickup"), isFeatureEnabled("dine_in")]);
  return ["DELIVERY", ...(pickup ? (["PICKUP"] as const) : []), ...(dineIn ? (["DINE_IN"] as const) : [])];
}

export async function listFeatureFlags() {
  const rows = await db.featureFlag.findMany();
  const byKey = new Map(rows.map((r) => [r.key, r]));
  return Object.values(FEATURES).map((f) => ({
    key: f.key,
    label: f.label,
    description: f.description,
    enabled: byKey.get(f.key)?.enabled ?? false,
    updatedAt: byKey.get(f.key)?.updatedAt.toISOString() ?? null,
  }));
}
