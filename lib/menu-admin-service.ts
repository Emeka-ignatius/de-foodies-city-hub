import { db } from "./db";
import { UserFacingError } from "./action-result";
import { endOfBusinessDay, isSoldOut } from "./branch-availability";

export interface BranchMenuRow {
  id: string;
  title: string;
  category: string;
  basePrice: number;
  /** null = this branch uses the base price */
  override: number | null;
  /** the dish's global switch; when off it is hidden everywhere regardless of the branch */
  globallyAvailable: boolean;
  availableAtBranch: boolean;
  soldOutToday: boolean;
}

export async function listBranches() {
  return db.branch.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true, isActive: true } });
}

/** Every dish in the shared catalog with this branch's overrides applied (dishes the branch hasn't customised still appear). */
export async function getBranchMenuTable(branchId: string): Promise<BranchMenuRow[]> {
  const items = await db.menuItem.findMany({
    orderBy: [{ category: { title: "asc" } }, { title: "asc" }],
    include: { category: { select: { title: true } }, branchAvailability: { where: { branchId } } },
  });
  const now = new Date();
  return items.map((i) => {
    const b = i.branchAvailability[0];
    return {
      id: i.id,
      title: i.title,
      category: i.category.title,
      basePrice: Number(i.basePrice),
      override: b?.branchPriceOverride != null ? Number(b.branchPriceOverride) : null,
      globallyAvailable: i.isAvailable,
      availableAtBranch: b?.isAvailableAtBranch ?? true,
      soldOutToday: isSoldOut(b?.soldOutUntil, now),
    };
  });
}

async function assertBranchAndItem(branchId: string, menuItemId: string) {
  const [branch, item] = await Promise.all([
    db.branch.findUnique({ where: { id: branchId }, select: { id: true } }),
    db.menuItem.findUnique({ where: { id: menuItemId }, select: { id: true } }),
  ]);
  if (!branch) throw new UserFacingError("Branch not found");
  if (!item) throw new UserFacingError("Dish not found");
}

const key = (branchId: string, menuItemId: string) => ({ branchId_menuItemId: { branchId, menuItemId } });

/** Pass null to go back to the base price. An override must be a real price (> 0), never a free item by accident. */
export async function setBranchPriceOverride(branchId: string, menuItemId: string, price: number | null) {
  if (price !== null && (!Number.isFinite(price) || price <= 0)) throw new UserFacingError("Enter a price above zero, or clear the field to use the base price");
  if (price !== null && price > 10_000_000) throw new UserFacingError("That price looks too high");
  await assertBranchAndItem(branchId, menuItemId);
  await db.branchMenuItem.upsert({
    where: key(branchId, menuItemId),
    update: { branchPriceOverride: price },
    create: { branchId, menuItemId, branchPriceOverride: price },
  });
}

export async function setBranchAvailability(branchId: string, menuItemId: string, available: boolean) {
  await assertBranchAndItem(branchId, menuItemId);
  await db.branchMenuItem.upsert({
    where: key(branchId, menuItemId),
    update: { isAvailableAtBranch: available },
    create: { branchId, menuItemId, isAvailableAtBranch: available },
  });
}

/** One tap during a busy shift. Sold out lasts until the end of the business day, then the dish returns by itself. */
export async function setSoldOutToday(branchId: string, menuItemId: string, soldOut: boolean, now = new Date()) {
  await assertBranchAndItem(branchId, menuItemId);
  const soldOutUntil = soldOut ? endOfBusinessDay(now) : null;
  await db.branchMenuItem.upsert({
    where: key(branchId, menuItemId),
    update: { soldOutUntil },
    create: { branchId, menuItemId, soldOutUntil },
  });
}
