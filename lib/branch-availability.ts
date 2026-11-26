/**
 * One definition of "can a customer order this at this branch right now?", shared by the
 * customer menu, the order action and the admin table so they can never disagree.
 */

/** Lagos is UTC+1 all year (no daylight saving). "Today" for sold-out purposes ends at Lagos midnight. */
const BUSINESS_TZ_OFFSET_MS = 3600_000;

export function endOfBusinessDay(now: Date = new Date()): Date {
  const local = new Date(now.getTime() + BUSINESS_TZ_OFFSET_MS);
  return new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + 1) - BUSINESS_TZ_OFFSET_MS);
}

export function isSoldOut(soldOutUntil: Date | null | undefined, now: Date = new Date()): boolean {
  return !!soldOutUntil && soldOutUntil.getTime() > now.getTime();
}

interface BranchRow {
  isAvailableAtBranch: boolean;
  soldOutUntil?: Date | null;
}

/**
 * @param itemAvailable the dish's global switch (MenuItem.isAvailable)
 * @param branchRow     the branch-specific row, or undefined when the branch hasn't customised the dish
 */
export function isOrderable(itemAvailable: boolean, branchRow: BranchRow | null | undefined, now: Date = new Date()): boolean {
  if (!itemAvailable) return false;
  if (!branchRow) return true;
  return branchRow.isAvailableAtBranch && !isSoldOut(branchRow.soldOutUntil, now);
}

/** Midnight at the start of the current Lagos day (the "today" used by the admin overview). */
export function startOfBusinessDay(now: Date = new Date()): Date {
  const local = new Date(now.getTime() + BUSINESS_TZ_OFFSET_MS);
  return new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()) - BUSINESS_TZ_OFFSET_MS);
}
