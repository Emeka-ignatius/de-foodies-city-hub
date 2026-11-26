import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockDb } = vi.hoisted(() => {
  const m: any = {
    category: { findMany: vi.fn(), findFirst: vi.fn(), findUnique: vi.fn(), create: vi.fn(), update: vi.fn(), delete: vi.fn() },
    menuItem: { findFirst: vi.fn(), findUnique: vi.fn(), create: vi.fn(), update: vi.fn(), delete: vi.fn(), count: vi.fn() },
    modifierGroup: { findFirst: vi.fn(), findUnique: vi.fn(), create: vi.fn(), update: vi.fn(), delete: vi.fn(), deleteMany: vi.fn() },
    modifierOption: { findFirst: vi.fn(), create: vi.fn(), deleteMany: vi.fn() },
    branchMenuItem: { deleteMany: vi.fn() },
    instantOrderItem: { count: vi.fn() },
    mealPrepMenuItem: { count: vi.fn() },
    subscriptionItem: { count: vi.fn() },
  };
  m.$transaction = async (fn: any) => fn(m);
  return { mockDb: m };
});
vi.mock("../../lib/db", () => ({ db: mockDb }));

import { createCategory, createDish, createGroup, createOption, deleteCategory, deleteDish, slugify, validateImageUrl } from "../../lib/catalog-service";

beforeEach(() => vi.clearAllMocks());

describe("photo links", () => {
  it("accepts https links on hosts the site can display, and empty clears it", () => {
    expect(validateImageUrl("")).toBeNull();
    expect(validateImageUrl("https://abc123.public.blob.vercel-storage.com/dishes/p.jpg")).toContain("blob.vercel-storage.com");
    expect(validateImageUrl("https://images.unsplash.com/photo-1")).toBeTruthy();
  });
  it("rejects other hosts, http and nonsense (they would break the menu page)", () => {
    expect(() => validateImageUrl("https://evil.example.com/a.jpg")).toThrow("can't be shown");
    expect(() => validateImageUrl("http://images.unsplash.com/a.jpg")).toThrow("can't be shown");
    expect(() => validateImageUrl("not a url")).toThrow("isn't valid");
    expect(() => validateImageUrl("https://blob.vercel-storage.com.evil.com/a.jpg")).toThrow("can't be shown");
  });
});

describe("slugs", () => {
  it("makes url-safe slugs", () => expect(slugify("  Jollof Rice & Chicken! ")).toBe("jollof-rice-chicken"));
});

describe("dishes", () => {
  const ok = { title: "Jollof", basePrice: 4500, categoryId: "c1" };
  beforeEach(() => {
    mockDb.category.findUnique.mockResolvedValue({ id: "c1" });
    mockDb.menuItem.findFirst.mockResolvedValue(null);
    mockDb.menuItem.findUnique.mockResolvedValue(null);
    mockDb.menuItem.create.mockResolvedValue({ id: "d1" });
  });

  it("creates a dish with a unique slug", async () => {
    mockDb.menuItem.findUnique.mockResolvedValueOnce({ id: "taken" }).mockResolvedValue(null);
    await createDish(ok);
    expect(mockDb.menuItem.create.mock.calls[0][0].data).toMatchObject({ slug: "jollof-2", basePrice: 4500, isAvailable: true });
  });

  it("refuses a free or negative price, a missing name and a duplicate name", async () => {
    await expect(createDish({ ...ok, basePrice: 0 })).rejects.toThrow("above zero");
    await expect(createDish({ ...ok, basePrice: -5 })).rejects.toThrow("above zero");
    await expect(createDish({ ...ok, title: "  " })).rejects.toThrow("Give the dish a name");
    mockDb.menuItem.findFirst.mockResolvedValue({ id: "x" });
    await expect(createDish(ok)).rejects.toThrow("already a dish called");
  });

  it("needs a real category", async () => {
    mockDb.category.findUnique.mockResolvedValue(null);
    await expect(createDish(ok)).rejects.toThrow("Choose a category");
  });

  it("a dish that was ordered (or is in a meal plan) is hidden, not deleted", async () => {
    mockDb.instantOrderItem.count.mockResolvedValue(2);
    mockDb.mealPrepMenuItem.count.mockResolvedValue(0);
    mockDb.subscriptionItem.count.mockResolvedValue(0);
    expect(await deleteDish("d1")).toEqual({ deactivatedOnly: true });
    expect(mockDb.menuItem.update).toHaveBeenCalledWith({ where: { id: "d1" }, data: { isAvailable: false } });
    expect(mockDb.menuItem.delete).not.toHaveBeenCalled();
  });

  it("a dish never ordered is really deleted along with its options", async () => {
    mockDb.instantOrderItem.count.mockResolvedValue(0);
    mockDb.mealPrepMenuItem.count.mockResolvedValue(0);
    mockDb.subscriptionItem.count.mockResolvedValue(0);
    expect(await deleteDish("d1")).toEqual({ deactivatedOnly: false });
    expect(mockDb.modifierOption.deleteMany).toHaveBeenCalled();
    expect(mockDb.menuItem.delete).toHaveBeenCalledWith({ where: { id: "d1" } });
  });
});

describe("categories", () => {
  it("won't delete a category that still has dishes", async () => {
    mockDb.menuItem.count.mockResolvedValue(3);
    await expect(deleteCategory("c1")).rejects.toThrow("still has 3 dishes");
    expect(mockDb.category.delete).not.toHaveBeenCalled();
  });

  it("won't create a duplicate category (any capitalisation)", async () => {
    mockDb.category.findFirst.mockResolvedValue({ id: "c1" });
    await expect(createCategory("rice")).rejects.toThrow("already a category");
  });
});

describe("option groups", () => {
  beforeEach(() => {
    mockDb.menuItem.findUnique.mockResolvedValue({ id: "d1" });
    mockDb.modifierGroup.findFirst.mockResolvedValue(null);
    mockDb.modifierGroup.findUnique.mockResolvedValue({ id: "g1" });
    mockDb.modifierOption.findFirst.mockResolvedValue(null);
  });

  it("a required group needs at least one pick; fewest can't exceed most", async () => {
    await createGroup("d1", { name: "Protein", isRequired: true, minSelect: 0, maxSelect: 2 });
    expect(mockDb.modifierGroup.create.mock.calls[0][0].data).toMatchObject({ minSelect: 1, maxSelect: 2, isRequired: true });
    await expect(createGroup("d1", { name: "X", isRequired: false, minSelect: 3, maxSelect: 2 })).rejects.toThrow("can't be more than");
    await expect(createGroup("d1", { name: "X", isRequired: false, minSelect: 0, maxSelect: 0 })).rejects.toThrow("between 1 and 20");
  });

  it("an extra can be free but never negative (a minus price would discount the order)", async () => {
    await createOption("g1", "Plain", 0);
    await expect(createOption("g1", "Bad", -500)).rejects.toThrow("can't be negative");
  });
});

describe("photos that ship with the site", () => {
  it("accepts menu photos so a dish can still be edited", () => {
    expect(validateImageUrl("/menu/jollof-rice.jpg")).toBe("/menu/jollof-rice.jpg");
  });
  it("rejects other local paths", () => {
    expect(() => validateImageUrl("/menu/../secret.jpg")).toThrow("isn't valid");
    expect(() => validateImageUrl("//evil.example.com/a.jpg")).toThrow("isn't valid");
  });
});
