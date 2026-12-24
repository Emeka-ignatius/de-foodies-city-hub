import { beforeEach, describe, expect, it, vi } from "vitest";

const branchFindMany = vi.fn();
const itemFindMany = vi.fn();

vi.mock("../../lib/db", () => ({
  db: {
    branch: { findMany: (...a: unknown[]) => branchFindMany(...a), findUnique: vi.fn() },
    menuItem: { findMany: (...a: unknown[]) => itemFindMany(...a) },
  },
}));

import { getPublicMenuCatalog } from "../../lib/menu-service";

const main = { id: "b1", name: "De-Foodies City Hub", isActive: false, openDays: [0, 1, 2, 3, 4, 5, 6], opensAt: null, closesAt: null, pauseMode: null, pausedUntil: null, pauseNote: null };

describe("menu when branches are paused", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    itemFindMany.mockResolvedValue([
      { id: "m1", slug: "jollof", title: "Jollof Rice", basePrice: "2000", imageUrl: null, isAvailable: true, category: { title: "Rice", slug: "rice" }, modifierGroups: [] },
    ]);
  });

  it("reads closed when every branch is paused (it used to read open)", async () => {
    branchFindMany.mockResolvedValue([main, { ...main, id: "b2", name: "Festac" }]);
    const res = await getPublicMenuCatalog();
    expect(res.isBranchActive).toBe(false);
    expect(res.status.kind).toBe("stopped");
    expect(res.branchName).toBe("De-Foodies City Hub");
  });

  it("stays open while at least one branch is taking orders", async () => {
    branchFindMany.mockResolvedValue([main, { ...main, id: "b2", name: "Festac", isActive: true }]);
    const res = await getPublicMenuCatalog();
    expect(res.isBranchActive).toBe(true);
    expect(res.branchName).toBe("Festac");
  });
});
