import { describe, it, expect } from "vitest";
import { computePlanPrice, nextDeliveryDate } from "../../lib/meal-plan-pricing";

describe("computePlanPrice", () => {
  it("applies the frequency discount then adds delivery", () => {
    const p = computePlanPrice({ mealsPerWeek: 10, weeksCovered: 1, pricePerMeal: 1000, discountPercent: 5, deliveryFee: 500 });
    expect(p).toMatchObject({ base: 10000, discount: 500, deliveryFee: 500, total: 10000, totalKobo: 1000000 });
  });
  it("a bi-weekly delivery covers two weeks of meals", () => {
    const p = computePlanPrice({ mealsPerWeek: 7, weeksCovered: 2, pricePerMeal: 1000, discountPercent: 10, deliveryFee: 500 });
    expect(p).toMatchObject({ mealsPerDelivery: 14, base: 14000, discount: 1400, total: 13100 });
  });
  it("never returns NaN when weeksCovered is missing (stale client / unmigrated column)", () => {
    const p = computePlanPrice({ mealsPerWeek: 7, pricePerMeal: 1000, discountPercent: 0, deliveryFee: 500 } as never);
    expect(p.mealsPerDelivery).toBe(7);
    expect(p.total).toBe(7500);
  });
  it("has no discount line at 0%", () => {
    const p = computePlanPrice({ mealsPerWeek: 4, weeksCovered: 1, pricePerMeal: 2500, discountPercent: 0, deliveryFee: 0 });
    expect(p.discount).toBe(0);
    expect(p.total).toBe(10000);
  });
  it("rounds to kobo without float drift", () => {
    const p = computePlanPrice({ mealsPerWeek: 3, weeksCovered: 1, pricePerMeal: 3333.33, discountPercent: 7.5, deliveryFee: 0 });
    expect(Number.isInteger(p.totalKobo)).toBe(true);
    expect(p.total).toBe(9249.99);
  });
});

describe("nextDeliveryDate", () => {
  it("lands on the configured weekday, outside the cutoff window", () => {
    const from = new Date(2026, 9, 20, 10, 0); // Tue 20 Oct 2026
    const d = nextDeliveryDate(from, 0, 48); // Sunday, 48h cutoff
    expect(d.getDay()).toBe(0);
    expect(d.getTime()).toBeGreaterThanOrEqual(from.getTime() + 48 * 3600_000);
    expect(d.getDate()).toBe(25);
  });
  it("skips to the following week when the cutoff has passed", () => {
    const from = new Date(2026, 9, 24, 10, 0); // Sat, Sunday is < 48h away
    expect(nextDeliveryDate(from, 0, 48).getDate()).toBe(1); // Sun 1 Nov
  });
});
