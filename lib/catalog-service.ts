import { db } from "./db";
import { UserFacingError } from "./action-result";

const clean = (s: string) => s.replace(/\s+/g, " ").trim();

export const slugify = (s: string) =>
  clean(s)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

/** Hosts next/image is configured to serve (see next.config.ts). A photo from anywhere else would break the menu page. */
export const IMAGE_HOST_SUFFIXES = [
  "lh3.googleusercontent.com",
  "images.unsplash.com",
  "res.cloudinary.com",
  ".public.blob.vercel-storage.com",
];

/** null/empty clears the photo. Otherwise it must be an https link on a host the site can display. */
export function validateImageUrl(raw: string | null | undefined): string | null {
  const url = (raw ?? "").trim();
  if (!url) return null;
  // Photos that ship with the site (public/menu)
  if (/^\/menu\/[a-z0-9-]+\.(jpg|png|webp)$/.test(url)) return url;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new UserFacingError("That photo link isn't valid. Upload a photo instead.");
  }
  const host = parsed.hostname.toLowerCase();
  const ok = parsed.protocol === "https:" && IMAGE_HOST_SUFFIXES.some((s) => (s.startsWith(".") ? host.endsWith(s) : host === s));
  if (!ok) throw new UserFacingError("That photo can't be shown on the site. Please upload it with the Upload button.");
  return url;
}

function name(value: string, what: string, max = 80) {
  const v = clean(value ?? "");
  if (!v) throw new UserFacingError(`Give the ${what} a name.`);
  if (v.length > max) throw new UserFacingError(`The ${what} name is too long (max ${max} characters).`);
  return v;
}

function money(value: number, what: string, { allowZero = false, max = 10_000_000 } = {}) {
  if (!Number.isFinite(value) || value < 0 || (!allowZero && value === 0)) {
    throw new UserFacingError(allowZero ? `${what} can't be negative.` : `${what} must be above zero.`);
  }
  if (value > max) throw new UserFacingError(`${what} looks too high.`);
  return Math.round(value * 100) / 100;
}

async function uniqueSlug(base: string, exists: (slug: string) => Promise<boolean>) {
  const root = slugify(base) || "item";
  let slug = root;
  for (let n = 2; await exists(slug); n++) slug = `${root}-${n}`;
  return slug;
}

// ───────────────────────── reading ─────────────────────────

export interface CatalogOption { id: string; name: string; priceDelta: number; isAvailable: boolean }
export interface CatalogGroup { id: string; name: string; isRequired: boolean; minSelect: number; maxSelect: number; options: CatalogOption[] }
export interface CatalogDish {
  id: string;
  title: string;
  description: string;
  basePrice: number;
  imageUrl: string | null;
  isAvailable: boolean;
  isBentoCombo: boolean;
  prepTimeMinutes: number;
  /** Pack charge per portion; null = automatic (constants/pricing.ts dishPack) */
  packFee: number | null;
  categoryId: string;
  groups: CatalogGroup[];
}
export interface CatalogCategory { id: string; title: string; displayOrder: number; isFeatured: boolean; dishCount: number }

export async function getCatalog(): Promise<{ categories: CatalogCategory[]; dishes: CatalogDish[] }> {
  const [categories, items] = await Promise.all([
    db.category.findMany({ orderBy: [{ displayOrder: "asc" }, { title: "asc" }], include: { _count: { select: { menuItems: true } } } }),
    db.menuItem.findMany({
      orderBy: { title: "asc" },
      include: { modifierGroups: { include: { options: { orderBy: { name: "asc" } } } } },
    }),
  ]);
  return {
    categories: categories.map((c) => ({ id: c.id, title: c.title, displayOrder: c.displayOrder, isFeatured: c.isFeatured, dishCount: c._count.menuItems })),
    dishes: items.map((i) => ({
      id: i.id,
      title: i.title,
      description: i.description ?? "",
      basePrice: Number(i.basePrice),
      imageUrl: i.imageUrl,
      isAvailable: i.isAvailable,
      isBentoCombo: i.isBentoCombo,
      prepTimeMinutes: i.prepTimeMinutes,
      packFee: i.packFee,
      categoryId: i.categoryId,
      groups: i.modifierGroups.map((g) => ({
        id: g.id,
        name: g.name,
        isRequired: g.isRequired,
        minSelect: g.minSelect,
        maxSelect: g.maxSelect,
        options: g.options.map((o) => ({ id: o.id, name: o.name, priceDelta: Number(o.priceDelta), isAvailable: o.isAvailable })),
      })),
    })),
  };
}

// ───────────────────────── categories ─────────────────────────

export async function createCategory(title: string, isFeatured = false) {
  const t = name(title, "category", 40);
  const clash = await db.category.findFirst({ where: { title: { equals: t, mode: "insensitive" } }, select: { id: true } });
  if (clash) throw new UserFacingError(`There's already a category called “${t}”.`);
  const slug = await uniqueSlug(t, async (s) => !!(await db.category.findUnique({ where: { slug: s }, select: { id: true } })));
  const last = await db.category.findFirst({ orderBy: { displayOrder: "desc" }, select: { displayOrder: true } });
  return db.category.create({ data: { title: t, slug, isFeatured, displayOrder: (last?.displayOrder ?? 0) + 1 } });
}

export async function updateCategory(id: string, patch: { title?: string; isFeatured?: boolean; displayOrder?: number }) {
  const existing = await db.category.findUnique({ where: { id }, select: { id: true } });
  if (!existing) throw new UserFacingError("Category not found.");
  const data: { title?: string; isFeatured?: boolean; displayOrder?: number } = {};
  if (patch.title !== undefined) {
    const t = name(patch.title, "category", 40);
    const clash = await db.category.findFirst({ where: { title: { equals: t, mode: "insensitive" }, NOT: { id } }, select: { id: true } });
    if (clash) throw new UserFacingError(`There's already a category called “${t}”.`);
    data.title = t; // the slug stays, so existing links don't break
  }
  if (patch.isFeatured !== undefined) data.isFeatured = patch.isFeatured;
  if (patch.displayOrder !== undefined) {
    if (!Number.isInteger(patch.displayOrder) || patch.displayOrder < 0 || patch.displayOrder > 1000) throw new UserFacingError("Order must be a whole number.");
    data.displayOrder = patch.displayOrder;
  }
  await db.category.update({ where: { id }, data });
}

export async function deleteCategory(id: string) {
  const count = await db.menuItem.count({ where: { categoryId: id } });
  if (count > 0) throw new UserFacingError(`This category still has ${count} dish${count === 1 ? "" : "es"}. Move or delete them first.`);
  await db.category.delete({ where: { id } });
}

// ───────────────────────── dishes ─────────────────────────

export interface DishInput {
  title: string;
  description?: string;
  basePrice: number;
  categoryId: string;
  imageUrl?: string | null;
  prepTimeMinutes?: number;
  /** Pack charge per portion in naira; null/undefined = automatic, 0 = no pack */
  packFee?: number | null;
  isBentoCombo?: boolean;
}

function dishFields(input: DishInput) {
  const description = (input.description ?? "").trim();
  if (description.length > 600) throw new UserFacingError("The description is too long (max 600 characters).");
  const prep = input.prepTimeMinutes ?? 20;
  if (!Number.isInteger(prep) || prep < 1 || prep > 240) throw new UserFacingError("Prep time must be between 1 and 240 minutes.");
  const packFee = input.packFee ?? null;
  if (packFee !== null && (!Number.isInteger(packFee) || packFee < 0 || packFee > 10000)) throw new UserFacingError("The pack charge must be a whole number of naira (0 for no pack), or empty for automatic.");
  return {
    title: name(input.title, "dish"),
    description: description || null,
    basePrice: money(input.basePrice, "The price"),
    imageUrl: validateImageUrl(input.imageUrl),
    prepTimeMinutes: prep,
    packFee,
    isBentoCombo: !!input.isBentoCombo,
  };
}

async function assertCategory(categoryId: string) {
  const c = await db.category.findUnique({ where: { id: categoryId }, select: { id: true } });
  if (!c) throw new UserFacingError("Choose a category for this dish.");
}

export async function createDish(input: DishInput) {
  await assertCategory(input.categoryId);
  const fields = dishFields(input);
  const clash = await db.menuItem.findFirst({ where: { title: { equals: fields.title, mode: "insensitive" } }, select: { id: true } });
  if (clash) throw new UserFacingError(`There's already a dish called “${fields.title}”.`);
  const slug = await uniqueSlug(fields.title, async (s) => !!(await db.menuItem.findUnique({ where: { slug: s }, select: { id: true } })));
  // No branch rows needed: a dish with no branch override is available everywhere at its base price.
  return db.menuItem.create({ data: { ...fields, slug, categoryId: input.categoryId, isAvailable: true } });
}

export async function updateDish(id: string, input: DishInput) {
  const existing = await db.menuItem.findUnique({ where: { id }, select: { id: true } });
  if (!existing) throw new UserFacingError("Dish not found.");
  await assertCategory(input.categoryId);
  const fields = dishFields(input);
  const clash = await db.menuItem.findFirst({ where: { title: { equals: fields.title, mode: "insensitive" }, NOT: { id } }, select: { id: true } });
  if (clash) throw new UserFacingError(`There's already a dish called “${fields.title}”.`);
  await db.menuItem.update({ where: { id }, data: { ...fields, categoryId: input.categoryId } });
}

/** The dish's global switch: off hides it at every branch. */
export async function setDishAvailable(id: string, available: boolean) {
  const existing = await db.menuItem.findUnique({ where: { id }, select: { id: true } });
  if (!existing) throw new UserFacingError("Dish not found.");
  await db.menuItem.update({ where: { id }, data: { isAvailable: available } });
}

/** A dish that was ever ordered (or is part of a meal plan) is hidden, not deleted, so past orders and plans stay intact. */
export async function deleteDish(id: string): Promise<{ deactivatedOnly: boolean }> {
  const [orders, plan, subs] = await Promise.all([
    db.instantOrderItem.count({ where: { menuItemId: id } }),
    db.mealPrepMenuItem.count({ where: { menuItemId: id } }),
    db.subscriptionItem.count({ where: { menuItemId: id } }),
  ]);
  if (orders + plan + subs > 0) {
    await db.menuItem.update({ where: { id }, data: { isAvailable: false } });
    return { deactivatedOnly: true };
  }
  await db.$transaction(async (tx) => {
    await tx.modifierOption.deleteMany({ where: { modifierGroup: { menuItemId: id } } });
    await tx.modifierGroup.deleteMany({ where: { menuItemId: id } });
    await tx.branchMenuItem.deleteMany({ where: { menuItemId: id } });
    await tx.menuItem.delete({ where: { id } });
  });
  return { deactivatedOnly: false };
}

// ───────────────────────── options ("Extras", "Size"…) ─────────────────────────

export interface GroupInput { name: string; isRequired: boolean; minSelect: number; maxSelect: number }

function groupFields(input: GroupInput) {
  const maxSelect = input.maxSelect;
  if (!Number.isInteger(maxSelect) || maxSelect < 1 || maxSelect > 20) throw new UserFacingError("“Most they can pick” must be between 1 and 20.");
  let minSelect = input.minSelect;
  if (input.isRequired) minSelect = Math.max(1, minSelect);
  if (!Number.isInteger(minSelect) || minSelect < 0) throw new UserFacingError("“Fewest they must pick” can't be negative.");
  if (minSelect > maxSelect) throw new UserFacingError("“Fewest they must pick” can't be more than “Most they can pick”.");
  return { name: name(input.name, "option group", 40), isRequired: input.isRequired, minSelect, maxSelect };
}

export async function createGroup(menuItemId: string, input: GroupInput) {
  const dish = await db.menuItem.findUnique({ where: { id: menuItemId }, select: { id: true } });
  if (!dish) throw new UserFacingError("Dish not found.");
  const fields = groupFields(input);
  const clash = await db.modifierGroup.findFirst({ where: { menuItemId, name: { equals: fields.name, mode: "insensitive" } }, select: { id: true } });
  if (clash) throw new UserFacingError(`This dish already has a group called “${fields.name}”.`);
  return db.modifierGroup.create({ data: { ...fields, menuItemId } });
}

export async function updateGroup(id: string, input: GroupInput) {
  const g = await db.modifierGroup.findUnique({ where: { id }, select: { id: true, menuItemId: true } });
  if (!g) throw new UserFacingError("Option group not found.");
  const fields = groupFields(input);
  const clash = await db.modifierGroup.findFirst({ where: { menuItemId: g.menuItemId, name: { equals: fields.name, mode: "insensitive" }, NOT: { id } }, select: { id: true } });
  if (clash) throw new UserFacingError(`This dish already has a group called “${fields.name}”.`);
  await db.modifierGroup.update({ where: { id }, data: fields });
}

/** Orders keep their own copy of what was picked, so deleting an option never changes past orders. */
export async function deleteGroup(id: string) {
  await db.$transaction(async (tx) => {
    await tx.modifierOption.deleteMany({ where: { modifierGroupId: id } });
    await tx.modifierGroup.delete({ where: { id } });
  });
}

export async function createOption(groupId: string, optionName: string, priceDelta: number) {
  const group = await db.modifierGroup.findUnique({ where: { id: groupId }, select: { id: true } });
  if (!group) throw new UserFacingError("Option group not found.");
  const n = name(optionName, "option", 40);
  const clash = await db.modifierOption.findFirst({ where: { modifierGroupId: groupId, name: { equals: n, mode: "insensitive" } }, select: { id: true } });
  if (clash) throw new UserFacingError(`“${n}” is already in this group.`);
  return db.modifierOption.create({ data: { modifierGroupId: groupId, name: n, priceDelta: money(priceDelta, "The extra price", { allowZero: true, max: 1_000_000 }) } });
}

export async function updateOption(id: string, patch: { name?: string; priceDelta?: number; isAvailable?: boolean }) {
  const opt = await db.modifierOption.findUnique({ where: { id }, select: { id: true, modifierGroupId: true } });
  if (!opt) throw new UserFacingError("Option not found.");
  const data: { name?: string; priceDelta?: number; isAvailable?: boolean } = {};
  if (patch.name !== undefined) {
    const n = name(patch.name, "option", 40);
    const clash = await db.modifierOption.findFirst({ where: { modifierGroupId: opt.modifierGroupId, name: { equals: n, mode: "insensitive" }, NOT: { id } }, select: { id: true } });
    if (clash) throw new UserFacingError(`“${n}” is already in this group.`);
    data.name = n;
  }
  if (patch.priceDelta !== undefined) data.priceDelta = money(patch.priceDelta, "The extra price", { allowZero: true, max: 1_000_000 });
  if (patch.isAvailable !== undefined) data.isAvailable = patch.isAvailable;
  await db.modifierOption.update({ where: { id }, data });
}

export async function deleteOption(id: string) {
  await db.modifierOption.delete({ where: { id } });
}
