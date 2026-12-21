import { db } from "./db";

/**
 * The branch a team member works at. Kitchen staff and riders linked to Festac see Festac's orders only; anyone
 * without a branch (usually admins) sees every branch. Read from the database on each request, so moving someone
 * to another branch takes effect straight away.
 */
export async function staffBranchId(userId: string | undefined | null): Promise<string | null> {
  if (!userId) return null;
  const u = await db.user.findUnique({ where: { id: userId }, select: { branchId: true } });
  return u?.branchId ?? null;
}

/** Prisma filter for "orders this person may see": nothing extra when they're not tied to a branch. */
export function branchScope(branchId: string | null): { branchId?: string } {
  return branchId ? { branchId } : {};
}
