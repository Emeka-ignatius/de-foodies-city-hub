import type { BentoMenuItem } from "../components/bento/BentoCard";

/**
 * The De-Foodies City Hub menu, as printed on the food menu flyer.
 * Used by `pnpm db:menu` (loads it into a real database), by prisma/seed.ts, and as the fallback when the database
 * can't be reached. Once loaded, prices and photos are changed in the admin (/admin/catalog), not here.
 * Soups are not here on purpose: they are cooked to order and priced per request.
 */
export const MENU_CATEGORY_LIST = [
  { slug: "combos", name: "Combos", order: 0 },
  { slug: "rice", name: "Rice", order: 1 },
  { slug: "spaghetti", name: "Spaghetti", order: 2 },
  { slug: "protein", name: "Protein", order: 3 },
  { slug: "extras", name: "Extras", order: 4 },
] as const;

type Slug = (typeof MENU_CATEGORY_LIST)[number]["slug"];

function dish(id: string, title: string, price: number, category: Slug, description = ""): BentoMenuItem {
  const cat = MENU_CATEGORY_LIST.find((c) => c.slug === category)!;
  return {
    id,
    slug: id,
    title,
    description,
    basePrice: price.toFixed(2),
    imageUrl: `/menu/${id}.jpg`,
    isAvailable: true,
    isFeatured: false,
    isCombo: false,
    category: { name: cat.name, slug: cat.slug },
  };
}

const PER_SCOOP = "Price is for one scoop.";

/** A required "pick one" list. Each extra is the difference from the cheapest option, which is in the base price. */
function pickOne(comboId: string, key: string, label: string, options: [name: string, extra: number][]) {
  return {
    id: `${comboId}-${key}`,
    name: label,
    isRequired: true,
    options: options.map(([name, extra], i) => ({ id: `${comboId}-${key}-${i}`, name, priceDelta: extra.toFixed(2) })),
  };
}

// White rice ₦500, jollof ₦600, fried ₦800, coconut ₦1,000 a scoop.
const rice = (comboId: string, scoops: number) =>
  pickOne(comboId, "rice", "Choose your rice", [
    ["White Rice", 0],
    ["Jollof Rice", 100 * scoops],
    ["Fried Rice", 300 * scoops],
    ["Coconut Rice", 500 * scoops],
  ]);

function combo(id: string, title: string, price: number, description: string, modifierGroups: BentoMenuItem["modifierGroups"]): BentoMenuItem {
  return { ...dish(id, title, price, "combos", description), isCombo: true, modifierGroups };
}

export const SEED_MENU: BentoMenuItem[] = [
  // Each starting price is exactly the flyer prices added up. Change them in /admin/catalog to offer a discount.
  combo("combo-rice-stew", "Rice, Stew & Plantain Combo", 3000, "2 scoops of rice, stew and plantain.", [rice("combo-rice-stew", 2)]),
  combo("combo-rice-chicken", "Rice & Chicken Combo", 3000, "2 scoops of rice, chicken and plantain.", [
    rice("combo-rice-chicken", 2),
    pickOne("combo-rice-chicken", "protein", "Choose your chicken", [
      ["Chicken Drumstick", 0],
      ["Chicken Thigh", 2500],
    ]),
  ]),
  combo("combo-spaghetti", "Spaghetti Combo", 4900, "Spaghetti with your choice of protein, an egg and plantain.", [
    pickOne("combo-spaghetti", "protein", "Choose your protein", [
      ["With Drumstick", 0],
      ["With Chicken Thigh", 2500],
      ["With Turkey", 3000],
    ]),
  ]),
  combo("combo-turkey-feast", "Turkey Rice Feast", 8000, "3 scoops of rice, turkey, plantain and salad.", [rice("combo-turkey-feast", 3)]),

  dish("jollof-rice", "Jollof Rice (scoop)", 600, "rice", PER_SCOOP),
  dish("fried-rice", "Fried Rice (scoop)", 800, "rice", PER_SCOOP),
  dish("white-rice", "White Rice (scoop)", 500, "rice", PER_SCOOP),
  dish("coconut-rice", "Coconut Rice (scoop)", 1000, "rice", PER_SCOOP),

  dish("spaghetti-drumstick", "Spaghetti with Drumstick", 4000, "spaghetti"),
  dish("spaghetti-chicken-thigh", "Spaghetti with Chicken Thigh", 6500, "spaghetti"),
  dish("spaghetti-turkey", "Spaghetti with Turkey", 7000, "spaghetti"),
  dish("spaghetti", "Spaghetti", 2500, "spaghetti"),

  dish("chicken-drumstick", "Chicken Drumstick", 1500, "protein"),
  dish("chicken-thigh", "Chicken Thigh", 4000, "protein"),
  dish("turkey", "Turkey", 5000, "protein"),
  dish("beef", "Beef", 500, "protein"),
  dish("eggs", "Eggs", 400, "protein"),
  dish("sausage", "Sausage", 500, "protein"),

  dish("plantain", "Plantain", 500, "extras"),
  dish("salad", "Salad", 1000, "extras"),
  dish("stew", "Stew", 1500, "extras"),
];
