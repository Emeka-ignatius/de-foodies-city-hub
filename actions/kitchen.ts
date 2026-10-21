"use server";

import { FulfillmentStatus } from "@prisma/client";
import { auth } from "../auth";
import { db } from "../lib/db";
import {
  changeOrderStatus,
  listDeliveryOrders,
  listKitchenOrders,
  reportDeliveryIssue,
} from "../lib/order-service";

const DELIVERY_ROLES = ["DELIVERY_AGENT", "ADMIN", "SYSTEM_ADMIN"];

export async function getDeliveryQueueAction() {
  const session = await auth();
  if (!session?.user || !DELIVERY_ROLES.includes(session.user.role)) throw new Error("Unauthorized");
  return listDeliveryOrders();
}

export async function reportDeliveryIssueAction(orderId: string, reason: string) {
  const session = await auth();
  if (!session?.user || !DELIVERY_ROLES.includes(session.user.role)) throw new Error("Unauthorized");
  if (!reason.trim()) throw new Error("Please describe the issue");
  await reportDeliveryIssue({ orderId, userId: session.user.id, reason });
}

export async function advanceOrderStatusAction(orderId: string, to: FulfillmentStatus) {
  const session = await auth();
  if (!session?.user) throw new Error("Not authenticated");
  return changeOrderStatus({ orderId, to, role: session.user.role, userId: session.user.id });
}

export async function getKitchenQueueAction() {
  const session = await auth();
  if (!session?.user || !["KITCHEN_STAFF", "ADMIN", "SYSTEM_ADMIN"].includes(session.user.role)) {
    throw new Error("Unauthorized");
  }
  return listKitchenOrders();
}

export async function setBranchActiveAction(branchId: string, isActive: boolean) {
  const session = await auth();
  if (!session?.user || !["ADMIN", "SYSTEM_ADMIN"].includes(session.user.role)) {
    throw new Error("Only admins can open or close a branch");
  }
  const branch = await db.branch.update({ where: { id: branchId }, data: { isActive } });
  return { isActive: branch.isActive };
}
