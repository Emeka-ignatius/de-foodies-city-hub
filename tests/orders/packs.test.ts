import { describe, it, expect } from "vitest";
import { dishPack, packCharge, TAKEAWAY_PACK_NAIRA } from "../../constants/pricing";
import { computePayable } from "../../lib/pricing";

const combo = { slug: "combo-rice-chicken", categorySlug: "combos", isCombo: true };
const feast = { slug: "combo-turkey-feast", categorySlug: "combos", isCombo: true };
const spaghetti = { slug: "spaghetti-turkey", categorySlug: "spaghetti" };
const salad = { slug: "salad", categorySlug: "extras" };
const jollof = { slug: "jollof-rice", categorySlug: "rice" };
const chicken = { slug: "chicken-thigh", categorySlug: "protein" };

describe("which dishes come in their own pack", () => {
  it("meals ₦400, the feast ₦600 (pack + salad container), salad ₦200, loose items share", () => {
    expect(dishPack(combo)).toBe(400);
    expect(dishPack(spaghetti)).toBe(400);
    expect(dishPack(feast)).toBe(600);
    expect(dishPack(salad)).toBe(200);
    expect(dishPack(jollof)).toBeNull();
    expect(dishPack(chicken)).toBeNull();
  });

  it("the admin's own pack charge wins, including 0 for no pack", () => {
    expect(dishPack({ ...jollof, packFee: 300 })).toBe(300);
    expect(dishPack({ ...combo, packFee: 0 })).toBe(0);
  });
});

describe("what an order pays for packs", () => {
  it("charges each meal's pack per portion", () => {
    expect(packCharge([{ pack: 400, quantity: 2 }, { pack: 600, quantity: 1 }], "DELIVERY")).toBe(1400);
  });

  it("loose items share ONE ₦400 pack, however many there are", () => {
    // 3 scoops of jollof + chicken + plantain
    expect(packCharge([{ pack: null, quantity: 3 }, { pack: null, quantity: 1 }, { pack: null, quantity: 1 }], "DELIVERY")).toBe(TAKEAWAY_PACK_NAIRA);
  });

  it("a combo with loose extras and a salad: 400 + shared 400 + 200", () => {
    expect(packCharge([{ pack: 400, quantity: 1 }, { pack: null, quantity: 2 }, { pack: 200, quantity: 1 }], "PICKUP")).toBe(1000);
  });

  it("dine-in pays nothing; a no-pack dish doesn't trigger the shared pack", () => {
    expect(packCharge([{ pack: 400, quantity: 2 }, { pack: null, quantity: 1 }], "DINE_IN")).toBe(0);
    expect(packCharge([{ pack: 0, quantity: 3 }], "DELIVERY")).toBe(0);
    expect(packCharge([], "DELIVERY")).toBe(0);
  });

  it("an old cart line with no pack info counts as loose", () => {
    expect(packCharge([{ quantity: 1 }], "DELIVERY")).toBe(400);
  });
});

describe("the amount Paystack charges", () => {
  it("adds packs to the total, with VAT on the food only", () => {
    const p = computePayable("10000", "DELIVERY", 2000, 800);
    expect(p.packFee).toBe("800.00");
    expect(p.tax).toBe("750.00");
    expect(p.total).toBe("13550.00"); // 10,000 + 800 packs + 2,000 delivery + 750 VAT
    expect(p.totalKobo).toBe(1_355_000);
  });

  it("orders from before packs were charged are unchanged", () => {
    expect(computePayable("10000", "DELIVERY", 2000).total).toBe("12750.00");
  });
});
