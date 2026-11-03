"use server";

import { auth } from "../auth";
import { getTablesForCustomer } from "../lib/tables-service";

/** Tables a dine-in customer can choose from at a branch: active ones, marked free / in use / theirs. */
export async function getAvailableTablesAction(branchId: string) {
  if (!branchId) return [];
  const session = await auth().catch(() => null);
  return getTablesForCustomer(branchId, session?.user?.id);
}
