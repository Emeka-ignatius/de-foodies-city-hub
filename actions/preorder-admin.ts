"use server";

import { revalidatePath } from "next/cache";
import { auth } from "../auth";
import { guard, UserFacingError } from "../lib/action-result";
import { markLeadContacted, releasePreorders } from "../lib/preorder-service";

async function requireAdmin() {
  const user = (await auth())?.user;
  if (!user || (user.role !== "ADMIN" && user.role !== "SYSTEM_ADMIN")) throw new UserFacingError("Only admins can do this.");
}

/** Opening day: let held pre-orders into the kitchen (one, some, or all when no ids are given). */
export async function releasePreordersAction(orderIds?: string[]) {
  return guard(async () => {
    await requireAdmin();
    const r = await releasePreorders(orderIds && orderIds.length ? orderIds : undefined);
    revalidatePath("/admin/preorders");
    revalidatePath("/kitchen");
    return r;
  });
}

export async function markLeadContactedAction(leadId: string) {
  return guard(async () => {
    await requireAdmin();
    await markLeadContacted(leadId);
    revalidatePath("/admin/preorders");
  });
}
