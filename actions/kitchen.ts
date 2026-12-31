"use server";

import { FulfillmentStatus } from "@prisma/client";
import { auth } from "../auth";
import { db } from "../lib/db";
import { guard, UserFacingError } from "../lib/action-result";
import {
  changeOrderStatus,
  claimDelivery,
  listDeliveryOrders,
  listKitchenOrders,
  reportDeliveryIssue,
} from "../lib/order-service";
import { staffBranchId } from "../lib/staff-branch";
import { clearSiteStatusCache, pauseBranch, resumeBranch } from "../lib/branch-pause-service";

const DELIVERY_ROLES = ["DELIVERY_AGENT", "ADMIN", "SYSTEM_ADMIN"];

/** Staff-facing failures that should reach the screen as readable text (production hides thrown messages). */
function friendly(err: unknown): never {
  const msg = err instanceof Error ? err.message : "";
  if (msg.includes("isn't assigned to you")) throw new UserFacingError("This delivery isn't assigned to you. Take it first.");
  if (msg.includes("already took")) throw new UserFacingError("Someone else already took this delivery.");
  if (msg.includes("updated by someone else")) throw new UserFacingError("Someone else just updated this order. Refreshing…");
  if (msg.includes("cannot move order")) throw new UserFacingError("You can't make that change to this order.");
  if (msg.includes("not been paid")) throw new UserFacingError("This order hasn't been paid yet.");
  if (msg.includes("belongs to another branch")) throw new UserFacingError("This order belongs to another branch.");
  throw err;
}

export async function getDeliveryQueueAction() {
  const session = await auth();
  if (!session?.user || !DELIVERY_ROLES.includes(session.user.role)) throw new Error("Unauthorized");
  return listDeliveryOrders({ id: session.user.id, role: session.user.role }, await staffBranchId(session.user.id));
}

export async function claimDeliveryAction(orderId: string) {
  return guard(async () => {
    const session = await auth();
    if (!session?.user || session.user.role !== "DELIVERY_AGENT") throw new UserFacingError("Only delivery agents can take deliveries.");
    try {
      await claimDelivery(session.user.id, orderId);
    } catch (err) {
      friendly(err);
    }
  });
}

export async function reportDeliveryIssueAction(orderId: string, reason: string) {
  return guard(async () => {
    const session = await auth();
    if (!session?.user || !DELIVERY_ROLES.includes(session.user.role)) throw new UserFacingError("You can't report issues.");
    if (!reason.trim()) throw new UserFacingError("Please describe the issue.");
    await reportDeliveryIssue({ orderId, userId: session.user.id, reason });
  });
}

export async function advanceOrderStatusAction(orderId: string, to: FulfillmentStatus) {
  return guard(async () => {
    const session = await auth();
    if (!session?.user) throw new UserFacingError("Please sign in again.");
    try {
      // Kitchen staff and riders tied to a branch can only move that branch's orders; admins aren't tied to one.
      const isAdmin = ["ADMIN", "SYSTEM_ADMIN"].includes(session.user.role);
      const branchId = isAdmin ? null : await staffBranchId(session.user.id);
      return await changeOrderStatus({ orderId, to, role: session.user.role, userId: session.user.id, staffBranchId: branchId });
    } catch (err) {
      friendly(err);
    }
  });
}

export async function getKitchenQueueAction() {
  const session = await auth();
  if (!session?.user || !["KITCHEN_STAFF", "ADMIN", "SYSTEM_ADMIN"].includes(session.user.role)) {
    throw new Error("Unauthorized");
  }
  return listKitchenOrders(await staffBranchId(session.user.id));
}

export async function setBranchActiveAction(branchId: string, isActive: boolean) {
  const session = await auth();
  if (!session?.user || !["ADMIN", "SYSTEM_ADMIN"].includes(session.user.role)) {
    throw new Error("Only admins can open or close a branch");
  }
  const branch = await db.branch.update({ where: { id: branchId }, data: { isActive } });
  clearSiteStatusCache();
  return { isActive: branch.isActive };
}

async function adminOnly() {
  const session = await auth();
  if (!session?.user || !["ADMIN", "SYSTEM_ADMIN"].includes(session.user.role)) throw new UserFacingError("Only admins can pause or resume a branch.");
}

/** Pause a branch: keep taking orders for later (LATER) or stop them (STOP). Ends by itself at the time given. */
export async function pauseBranchAction(input: unknown) {
  return guard(async () => {
    await adminOnly();
    await pauseBranch(input);
  });
}

export async function resumeBranchAction(branchId: string) {
  return guard(async () => {
    await adminOnly();
    if (typeof branchId !== "string" || !branchId || branchId.length > 40) throw new UserFacingError("That branch wasn't found.");
    await resumeBranch(branchId);
  });
}
