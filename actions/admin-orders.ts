"use server";

import { revalidatePath } from "next/cache";
import { auth } from "../auth";
import { guard, UserFacingError } from "../lib/action-result";
import { adminSetStatus, assignDelivery, bookCourier, cancelOrder, locateOrderAddress, quoteOrderDelivery, refreshCourier, releaseCourier, retryRefund } from "../lib/admin-orders-service";

async function requireAdmin() {
  const user = (await auth())?.user;
  if (!user || (user.role !== "ADMIN" && user.role !== "SYSTEM_ADMIN")) throw new UserFacingError("Only admins can change orders.");
  return { id: user.id, role: user.role as string };
}

const run = <T>(fn: (actor: { id: string; role: string }) => Promise<T>) =>
  guard(async () => {
    const r = await fn(await requireAdmin());
    revalidatePath("/admin/orders");
    revalidatePath("/admin");
    return r;
  });

export async function adminSetOrderStatusAction(orderId: string, to: string) {
  return run((a) => adminSetStatus(a, orderId, to).then(() => undefined));
}
export async function cancelOrderAction(orderId: string, reason: string) {
  return run((a) => cancelOrder(a, orderId, reason));
}
export async function assignDeliveryAction(orderId: string, agentId: string | null) {
  return run((a) => assignDelivery(a, orderId, agentId));
}
export async function retryRefundAction(orderId: string) {
  return run((a) => retryRefund(a, orderId));
}
/** Read-only price check, so no page refresh is needed. */
export async function quoteOrderDeliveryAction(orderId: string) {
  return guard(async () => {
    await requireAdmin();
    return quoteOrderDelivery(orderId);
  });
}
export async function locateOrderAddressAction(orderId: string) {
  return run(() => locateOrderAddress(orderId));
}
export async function bookCourierAction(orderId: string) {
  return run((a) => bookCourier(a, orderId));
}
export async function releaseCourierAction(orderId: string) {
  return run((a) => releaseCourier(a, orderId));
}
export async function refreshCourierAction(orderId: string) {
  return run(() => refreshCourier(orderId));
}
