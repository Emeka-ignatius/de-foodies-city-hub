import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockDb } = vi.hoisted(() => ({
  mockDb: {
    branch: { findUnique: vi.fn() },
    menuItem: { findUnique: vi.fn(), findMany: vi.fn() },
    branchMenuItem: { upsert: vi.fn() },
  },
}));
vi.mock("../../lib/db", () => ({ db: mockDb }));

import { endOfBusinessDay, isOrderable, isSoldOut } from "../../lib/branch-availability";
import {
  getBranchMenuTable,
  setBranchAvailability,
  setBranchPriceOverride,
  setSoldOutToday,
} from "../../lib/menu-admin-service";

describe("business day (Lagos, UTC+1)", () => {
  it("ends at Lagos midnight, i.e. 23:00 UTC", () => {
    const end = endOfBusinessDay(new Date("2026-11-02T10:00:00Z"));
    expect(end.toISOString()).toBe("2026-11-02T23:00:00.000Z");
  });

  it("just after Lagos midnight belongs to the NEW day", () => {
    // 23:30 UTC on 2 Nov is 00:30 on 3 Nov in Lagos
    const end = endOfBusinessDay(new Date("2026-11-02T23:30:00Z"));
    expect(end.toISOString()).toBe("2026-11-03T23:00:00.000Z");
  });

  it("an item sold out in the evening is back the next morning", () => {
    const evening = new Date("2026-11-02T18:00:00Z"); // 19:00 Lagos
    const until = endOfBusinessDay(evening);
    expect(isSoldOut(until, new Date("2026-11-02T22:59:00Z"))).toBe(true);
    expect(isSoldOut(until, new Date("2026-11-02T23:00:01Z"))).toBe(false);
  });
});

describe("isOrderable", () => {
  const now = new Date("2026-11-02T10:00:00Z");
  const later = new Date("2026-11-02T23:00:00Z");

  it("is orderable when the branch hasn't customised the dish", () => {
    expect(isOrderable(true, undefined, now)).toBe(true);
  });
  it("global switch off beats everything", () => {
    expect(isOrderable(false, { isAvailableAtBranch: true }, now)).toBe(false);
  });
  it("branch switch off hides it at that branch", () => {
    expect(isOrderable(true, { isAvailableAtBranch: false }, now)).toBe(false);
  });
  it("sold out today hides it until the end of the day only", () => {
    expect(isOrderable(true, { isAvailableAtBranch: true, soldOutUntil: later }, now)).toBe(false);
    expect(isOrderable(true, { isAvailableAtBranch: true, soldOutUntil: later }, new Date("2026-11-02T23:30:00Z"))).toBe(true);
  });
});

describe("menu admin service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockDb.branch.findUnique.mockResolvedValue({ id: "b1" });
    mockDb.menuItem.findUnique.mockResolvedValue({ id: "m1" });
  });

  it("rejects a zero, negative or absurd override (a free dish must never happen by accident)", async () => {
    await expect(setBranchPriceOverride("b1", "m1", 0)).rejects.toThrow("above zero");
    await expect(setBranchPriceOverride("b1", "m1", -5)).rejects.toThrow("above zero");
    await expect(setBranchPriceOverride("b1", "m1", NaN)).rejects.toThrow("above zero");
    await expect(setBranchPriceOverride("b1", "m1", 99_999_999)).rejects.toThrow("too high");
    expect(mockDb.branchMenuItem.upsert).not.toHaveBeenCalled();
  });

  it("saves an override, and clears it back to the base price with null", async () => {
    await setBranchPriceOverride("b1", "m1", 2500);
    expect(mockDb.branchMenuItem.upsert.mock.calls[0][0]).toMatchObject({
      where: { branchId_menuItemId: { branchId: "b1", menuItemId: "m1" } },
      update: { branchPriceOverride: 2500 },
      create: { branchId: "b1", menuItemId: "m1", branchPriceOverride: 2500 },
    });
    await setBranchPriceOverride("b1", "m1", null);
    expect(mockDb.branchMenuItem.upsert.mock.calls[1][0].update).toEqual({ branchPriceOverride: null });
  });

  it("refuses unknown branches and dishes", async () => {
    mockDb.branch.findUnique.mockResolvedValue(null);
    await expect(setBranchAvailability("nope", "m1", false)).rejects.toThrow("Branch not found");
    mockDb.branch.findUnique.mockResolvedValue({ id: "b1" });
    mockDb.menuItem.findUnique.mockResolvedValue(null);
    await expect(setBranchAvailability("b1", "nope", false)).rejects.toThrow("Dish not found");
  });

  it("creates the branch row on first customisation (dishes added later have none yet)", async () => {
    await setBranchAvailability("b1", "m1", false);
    expect(mockDb.branchMenuItem.upsert.mock.calls[0][0].create).toMatchObject({ isAvailableAtBranch: false });
  });

  it("Mark Sold Out Today sets the end-of-day time; Back In Stock clears it", async () => {
    await setSoldOutToday("b1", "m1", true, new Date("2026-11-02T10:00:00Z"));
    expect(mockDb.branchMenuItem.upsert.mock.calls[0][0].update.soldOutUntil.toISOString()).toBe("2026-11-02T23:00:00.000Z");
    await setSoldOutToday("b1", "m1", false);
    expect(mockDb.branchMenuItem.upsert.mock.calls[1][0].update).toEqual({ soldOutUntil: null });
  });

  it("table lists every dish, applying this branch's override and sold-out state", async () => {
    mockDb.menuItem.findMany.mockResolvedValue([
      {
        id: "m1", title: "Jollof", isAvailable: true, basePrice: "3000.00", category: { title: "Rice" },
        branchAvailability: [{ branchPriceOverride: "3500.00", isAvailableAtBranch: true, soldOutUntil: new Date(Date.now() + 3600_000) }],
      },
      { id: "m2", title: "Egusi", isAvailable: false, basePrice: "2500.00", category: { title: "Soups" }, branchAvailability: [] },
    ]);
    const rows = await getBranchMenuTable("b1");
    expect(rows[0]).toMatchObject({ id: "m1", basePrice: 3000, override: 3500, soldOutToday: true, availableAtBranch: true });
    expect(rows[1]).toMatchObject({ id: "m2", override: null, globallyAvailable: false, availableAtBranch: true, soldOutToday: false });
  });
});
