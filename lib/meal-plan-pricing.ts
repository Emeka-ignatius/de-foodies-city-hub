/**
 * Meal-prep plan pricing. Pure numbers (no Prisma import) so the exact same function
 * powers the live preview in the browser and the authoritative calculation on the server.
 * All inputs come from admin-configured rows, nothing is hardcoded here.
 */

export interface PlanPriceInput {
  mealsPerWeek: number;
  /** Weeks of meals one delivery covers (Weekly 1, Bi-Weekly 2, Monthly 4…). */
  weeksCovered: number;
  pricePerMeal: number;
  discountPercent: number;
  deliveryFee: number;
}

export interface PlanPrice {
  mealsPerDelivery: number;
  base: number;
  discount: number;
  deliveryFee: number;
  total: number;
  totalKobo: number;
}

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/** Missing / non-numeric input (e.g. a column not migrated yet) falls back instead of producing NaN. */
const num = (n: unknown, fallback = 0) => (typeof n === "number" && Number.isFinite(n) ? n : fallback);

export function computePlanPrice(i: PlanPriceInput): PlanPrice {
  const mealsPerDelivery = num(i.mealsPerWeek) * Math.max(1, num(i.weeksCovered, 1));
  const deliveryFee = num(i.deliveryFee);
  const base = round2(mealsPerDelivery * num(i.pricePerMeal));
  const discount = round2((base * num(i.discountPercent)) / 100);
  const total = round2(base - discount + deliveryFee);
  return {
    mealsPerDelivery,
    base,
    discount,
    deliveryFee: round2(deliveryFee),
    total,
    totalKobo: Math.round(total * 100),
  };
}

/**
 * First delivery day (midnight, local time) on the configured weekday (0 = Sunday)
 * that is at least `cutoffHours` away from `from`.
 */
export function nextDeliveryDate(from: Date, weekday: number, cutoffHours: number): Date {
  const earliest = new Date(from.getTime() + cutoffHours * 3600_000);
  const d = new Date(earliest);
  d.setHours(0, 0, 0, 0);
  if (d.getTime() < earliest.getTime()) d.setDate(d.getDate() + 1);
  while (d.getDay() !== weekday) d.setDate(d.getDate() + 1);
  return d;
}

export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
