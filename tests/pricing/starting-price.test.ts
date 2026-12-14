import { describe, it, expect } from "vitest";
import { startingPrice, startingPriceOf } from "../../lib/starting-price";
import { SEED_MENU } from "../../constants/seed-menu";

const opt = (priceDelta: number, isAvailable = true) => ({ priceDelta, isAvailable });

describe("starting price ('from' price) for dishes with choices", () => {
  it("is the base price when the cheapest option of every required choice is free", () => {
    const r = startingPrice(3000, [
      { required: true, options: [opt(0), opt(200), opt(600)] },
      { required: true, options: [opt(0), opt(2500)] },
    ]);
    expect(r).toEqual({ price: 3000, from: true });
  });

  it("adds the cheapest pick when no option is free, so the card never promises a price nobody can get", () => {
    expect(startingPrice(3000, [{ required: true, options: [opt(500), opt(2500)] }])).toEqual({ price: 3500, from: true });
  });

  it("ignores options that are switched off", () => {
    // the cheap option is off, so the cheapest real way to order is +1000
    expect(startingPrice(3000, [{ required: true, options: [opt(0, false), opt(1000), opt(2000)] }])).toEqual({ price: 4000, from: true });
  });

  it("optional extras never raise or label the price", () => {
    expect(startingPrice(1500, [{ required: false, options: [opt(500), opt(1000)] }])).toEqual({ price: 1500, from: false });
  });

  it("a dish with no choice shows its plain price", () => {
    expect(startingPrice("4000.00")).toEqual({ price: 4000, from: false });
    expect(startingPrice(4000, [{ required: true, options: [opt(0)] }])).toEqual({ price: 4000, from: false });
  });

  it("the Rice & Chicken Combo starts at ₦3,000 (drumstick) and the thigh really costs ₦2,500 more", () => {
    const combo = SEED_MENU.find((i) => i.slug === "combo-rice-chicken")!;
    expect(startingPriceOf(combo)).toEqual({ price: 3000, from: true });
    const chicken = combo.modifierGroups!.find((g) => g.name === "Choose your chicken")!;
    expect(chicken.options.map((o) => [o.name, Number(o.priceDelta)])).toEqual([
      ["Chicken Drumstick", 0],
      ["Chicken Thigh", 2500],
    ]);
  });

  it("every combo on the menu starts at a price someone can actually order", () => {
    for (const item of SEED_MENU.filter((i) => i.isCombo)) {
      const { price } = startingPriceOf(item);
      // base + the cheapest pick of each required group, exactly as the server will charge it
      const cheapest = (item.modifierGroups ?? []).filter((g) => g.isRequired).reduce((sum, g) => sum + Math.min(...g.options.map((o) => Number(o.priceDelta))), 0);
      expect(price).toBe(Number(item.basePrice) + cheapest);
    }
  });
});
