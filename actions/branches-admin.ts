"use server";

import { revalidatePath } from "next/cache";
import { auth } from "../auth";
import { guard, UserFacingError } from "../lib/action-result";
import { findBranchOnMap, saveBranch, type BranchInput } from "../lib/branch-admin-service";

async function requireAdmin() {
  const user = (await auth())?.user;
  if (!user || (user.role !== "ADMIN" && user.role !== "SYSTEM_ADMIN")) throw new UserFacingError("Only admins can manage branches.");
  return user;
}

export async function saveBranchAction(id: string | null, input: BranchInput) {
  return guard(async () => {
    await requireAdmin();
    const r = await saveBranch(id, input);
    revalidatePath("/admin/branches");
    revalidatePath("/admin");
    revalidatePath("/checkout");
    return r;
  });
}

export async function findBranchOnMapAction(query: string) {
  return guard(async () => {
    await requireAdmin();
    return findBranchOnMap(query);
  });
}
