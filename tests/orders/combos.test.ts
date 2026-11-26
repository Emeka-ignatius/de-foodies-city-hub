import { describe, it, expect } from "vitest";
import { SEED_MENU } from "../../constants/seed-menu";
import { resolveModifiers } from "../../lib/modifiers";

const price = (id: string) => Number(SEED_MENU.find((i) => i.id === id)!.basePrice);

/** What the server would charge for a combo with these choices. */
function comboTotal(id: string, picks: string[]) {
  const dish = SEED_MENU.find((i) => i.id === id)!;
  const groups = (dish.modifierGroups ?? []).map((g) => ({ ...g, minSelect: 1, maxSelect: 1, options: g.options.map((o) => ({ ...o, isAvailable: true })) }));
  const r = resolveModifiers({ title: dish.title, modifierGroups: groups }, picks.map((name) => ({ name })));
  if (!r.ok) throw new Error(r.error);
  return Number(dish.basePrice) + r.modifiers.reduce((n, m) => n + Number(m.priceDelta), 0);
}

describe("combo prices are the flyer prices added up", () => {
  it("rice, stew and plantain", () => {
    for (const [pick, slug] of [["White Rice", "white-rice"], ["Jollof Rice", "jollof-rice"], ["Fried Rice", "fried-rice"], ["Coconut Rice", "coconut-rice"]]) {
      expect(comboTotal("combo-rice-stew", [pick])).toBe(2 * price(slug) + price("stew") + price("plantain"));
    }
  });
  it("rice and chicken", () => {
    expect(comboTotal("combo-rice-chicken", ["Jollof Rice", "Chicken Drumstick"])).toBe(2 * price("jollof-rice") + price("chicken-drumstick") + price("plantain"));
    expect(comboTotal("combo-rice-chicken", ["Coconut Rice", "Chicken Thigh"])).toBe(2 * price("coconut-rice") + price("chicken-thigh") + price("plantain"));
  });
  it("spaghetti", () => {
    for (const [pick, slug] of [["With Drumstick", "spaghetti-drumstick"], ["With Chicken Thigh", "spaghetti-chicken-thigh"], ["With Turkey", "spaghetti-turkey"]]) {
      expect(comboTotal("combo-spaghetti", [pick])).toBe(price(slug) + price("eggs") + price("plantain"));
    }
  });
  it("turkey feast", () => {
    expect(comboTotal("combo-turkey-feast", ["Fried Rice"])).toBe(3 * price("fried-rice") + price("turkey") + price("plantain") + price("salad"));
  });
  it("cannot be ordered without making every choice", () => {
    expect(() => comboTotal("combo-rice-chicken", ["Jollof Rice"])).toThrow("choose");
  });
});
