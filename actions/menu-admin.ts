"use server";

import { revalidatePath } from "next/cache";
import { auth } from "../auth";
import { guard, UserFacingError } from "../lib/action-result";
import { setBranchAvailability, setBranchPriceOverride, setSoldOutToday } from "../lib/menu-admin-service";

async function requireAdmin() {
  const session = await auth();
  const role = session?.user?.role;
  if (role !== "ADMIN" && role !== "SYSTEM_ADMIN") throw new UserFacingError("Only admins can change the menu.");
}

// A change here must show on the customer menu straight away: no separate publish step.
const refresh = () => {
  revalidatePath("/");
  revalidatePath("/admin/menu");
};

// Results (not thrown errors) so messages like "Enter a price above zero" reach the screen in production.

export async function setBranchPriceAction(branchId: string, menuItemId: string, price: number | null) {
  return guard(async () => {
    await requireAdmin();
    await setBranchPriceOverride(branchId, menuItemId, price);
    refresh();
  });
}

export async function setBranchAvailabilityAction(branchId: string, menuItemId: string, available: boolean) {
  return guard(async () => {
    await requireAdmin();
    await setBranchAvailability(branchId, menuItemId, available);
    refresh();
  });
}

export async function setSoldOutTodayAction(branchId: string, menuItemId: string, soldOut: boolean) {
  return guard(async () => {
    await requireAdmin();
    await setSoldOutToday(branchId, menuItemId, soldOut);
    refresh();
  });
}
