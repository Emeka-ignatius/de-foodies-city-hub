import { DeliveryConsole } from "../../components/delivery/DeliveryConsole";
import { auth } from "../../auth";
import { listDeliveryOrders } from "../../lib/order-service";
import { requirePageRole, DELIVERY_ROLES } from "@/lib/page-guard";
import { staffBranchId } from "@/lib/staff-branch";

export const dynamic = "force-dynamic";

export default async function DeliveryPage() {
  await requirePageRole(DELIVERY_ROLES, "/delivery"); // must run before any data loads (see lib/page-guard.ts)
  const user = (await auth())?.user;
  const orders = user ? await listDeliveryOrders({ id: user.id, role: user.role }, await staffBranchId(user.id)) : [];
  return <DeliveryConsole initialOrders={orders} />;
}
