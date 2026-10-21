"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { auth } from "../auth";
import { db } from "../lib/db";

async function requireAdmin() {
  const session = await auth();
  const role = session?.user?.role;
  if (role !== "ADMIN" && role !== "SYSTEM_ADMIN") throw new Error("Admins only");
  return session!.user;
}

const refresh = () => {
  revalidatePath("/admin/meal-prep");
  revalidatePath("/subscriptions");
};

const TierSchema = z.object({
  id: z.string().optional(),
  mealsPerWeek: z.number().int().min(1).max(100),
  pricePerMeal: z.number().min(0).max(1_000_000),
  isPopular: z.boolean(),
  isPublished: z.boolean(),
  sortOrder: z.number().int().default(0),
});

export async function saveTierAction(input: z.infer<typeof TierSchema>) {
  await requireAdmin();
  const d = TierSchema.parse(input);
  const data = {
    mealsPerWeek: d.mealsPerWeek,
    pricePerMeal: d.pricePerMeal,
    isPopular: d.isPopular,
    isPublished: d.isPublished,
    sortOrder: d.sortOrder,
  };
  // Only one tier carries the "Popular" badge.
  await db.$transaction([
    ...(d.isPopular ? [db.mealPlanTier.updateMany({ where: { id: { not: d.id ?? "" } }, data: { isPopular: false } })] : []),
    d.id
      ? db.mealPlanTier.update({ where: { id: d.id }, data })
      : db.mealPlanTier.create({ data }),
  ]);
  refresh();
}

export async function deleteTierAction(id: string) {
  await requireAdmin();
  const inUse = await db.subscription.count({ where: { tierId: id } });
  if (inUse > 0) {
    // Existing subscribers keep their plan; just stop selling it.
    await db.mealPlanTier.update({ where: { id }, data: { isPublished: false } });
  } else {
    await db.mealPlanTier.delete({ where: { id } });
  }
  refresh();
  return { unpublishedOnly: inUse > 0 };
}

const FrequencySchema = z.object({
  cadence: z.enum(["WEEKLY", "BIWEEKLY", "MONTHLY"]),
  label: z.string().min(1).max(40),
  description: z.string().max(120).optional(),
  discountPercent: z.number().min(0).max(100),
  weeksCovered: z.number().int().min(1).max(12),
  isPublished: z.boolean(),
  sortOrder: z.number().int().default(0),
});

export async function saveFrequencyAction(input: z.infer<typeof FrequencySchema>) {
  await requireAdmin();
  const d = FrequencySchema.parse(input);
  const { cadence, ...rest } = d;
  await db.mealPlanFrequency.upsert({ where: { cadence }, update: rest, create: { cadence, ...rest } });
  refresh();
}

const SettingsSchema = z.object({
  deliveryFee: z.number().min(0).max(1_000_000),
  deliveryWeekday: z.number().int().min(0).max(6),
  changeCutoffHours: z.number().int().min(0).max(24 * 14),
});

export async function saveSettingsAction(input: z.infer<typeof SettingsSchema>) {
  await requireAdmin();
  const d = SettingsSchema.parse(input);
  await db.mealPlanSettings.upsert({ where: { id: "default" }, update: d, create: { id: "default", ...d } });
  refresh();
}

export async function setMealPrepItemAction(menuItemId: string, on: boolean) {
  await requireAdmin();
  if (on) {
    await db.mealPrepMenuItem.upsert({ where: { menuItemId }, update: {}, create: { menuItemId } });
  } else {
    await db.mealPrepMenuItem.deleteMany({ where: { menuItemId } });
  }
  refresh();
}
