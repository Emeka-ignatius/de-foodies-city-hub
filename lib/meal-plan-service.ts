import { db } from "./db";

export interface PublicMealPlan {
  tiers: { id: string; mealsPerWeek: number; pricePerMeal: number; isPopular: boolean }[];
  frequencies: { id: string; cadence: string; label: string; description: string | null; discountPercent: number; weeksCovered: number }[];
  settings: { deliveryFee: number; deliveryWeekday: number; changeCutoffHours: number };
  menu: { id: string; title: string; description: string | null; imageUrl: string | null; category: string }[];
}

async function getSettings() {
  const s = await db.mealPlanSettings.findUnique({ where: { id: "default" } });
  return {
    deliveryFee: Number(s?.deliveryFee ?? 0),
    deliveryWeekday: s?.deliveryWeekday ?? 0,
    changeCutoffHours: s?.changeCutoffHours ?? 48,
  };
}

/** What customers see: published tiers/frequencies and admin-selected dishes only. */
export async function getPublicMealPlan(): Promise<PublicMealPlan> {
  const [tiers, frequencies, settings, menu] = await Promise.all([
    db.mealPlanTier.findMany({ where: { isPublished: true }, orderBy: [{ sortOrder: "asc" }, { mealsPerWeek: "asc" }] }),
    db.mealPlanFrequency.findMany({ where: { isPublished: true }, orderBy: { sortOrder: "asc" } }),
    getSettings(),
    db.mealPrepMenuItem.findMany({
      where: { menuItem: { isAvailable: true } },
      orderBy: { sortOrder: "asc" },
      include: { menuItem: { include: { category: true } } },
    }),
  ]);

  return {
    tiers: tiers.map((t) => ({
      id: t.id,
      mealsPerWeek: t.mealsPerWeek,
      pricePerMeal: Number(t.pricePerMeal),
      isPopular: t.isPopular,
    })),
    frequencies: frequencies.map((f) => ({
      id: f.id,
      cadence: f.cadence,
      label: f.label,
      description: f.description,
      discountPercent: Number(f.discountPercent),
      weeksCovered: f.weeksCovered ?? 1,
    })),
    settings,
    menu: menu.map((m) => ({
      id: m.menuItem.id,
      title: m.menuItem.title,
      description: m.menuItem.description,
      imageUrl: m.menuItem.imageUrl,
      category: m.menuItem.category.title,
    })),
  };
}

/** Everything, including unpublished rows, for the admin editor. */
export async function getAdminMealPlan() {
  const [tiers, frequencies, settings, items, selected] = await Promise.all([
    db.mealPlanTier.findMany({ orderBy: [{ sortOrder: "asc" }, { mealsPerWeek: "asc" }] }),
    db.mealPlanFrequency.findMany({ orderBy: { sortOrder: "asc" } }),
    getSettings(),
    db.menuItem.findMany({ orderBy: { title: "asc" }, select: { id: true, title: true, isAvailable: true } }),
    db.mealPrepMenuItem.findMany({ select: { menuItemId: true } }),
  ]);
  return {
    tiers: tiers.map((t) => ({
      id: t.id,
      mealsPerWeek: t.mealsPerWeek,
      pricePerMeal: Number(t.pricePerMeal),
      isPopular: t.isPopular,
      isPublished: t.isPublished,
      sortOrder: t.sortOrder,
    })),
    frequencies: frequencies.map((f) => ({
      cadence: f.cadence,
      label: f.label,
      description: f.description ?? "",
      discountPercent: Number(f.discountPercent),
      weeksCovered: f.weeksCovered ?? 1,
      isPublished: f.isPublished,
      sortOrder: f.sortOrder,
    })),
    settings,
    items,
    selectedIds: selected.map((s) => s.menuItemId),
  };
}
