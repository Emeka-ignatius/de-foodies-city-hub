import { db } from "./db";

/** Every gateable feature. Add new keys here; SYSTEM_ADMIN toggles them at /admin/features. */
export const FEATURES = {
  MEAL_PREP: { key: "meal_prep", label: "Meal-Prep Subscriptions", description: "Weekly / monthly meal plans. While off, visitors see a Coming Soon page and no one can subscribe." },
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
