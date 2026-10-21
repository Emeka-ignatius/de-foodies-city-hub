import { DeliveryConsole } from "../../components/delivery/DeliveryConsole";
import { listDeliveryOrders } from "../../lib/order-service";

export const dynamic = "force-dynamic";

export default async function DeliveryPage() {
  const orders = await listDeliveryOrders();
  return <DeliveryConsole initialOrders={orders} />;
}
