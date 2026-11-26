import { DeliveryConsole } from "../../components/delivery/DeliveryConsole";
import { auth } from "../../auth";
import { listDeliveryOrders } from "../../lib/order-service";

export const dynamic = "force-dynamic";

export default async function DeliveryPage() {
  const user = (await auth())?.user;
  const orders = user ? await listDeliveryOrders({ id: user.id, role: user.role }) : [];
  return <DeliveryConsole initialOrders={orders} />;
}
