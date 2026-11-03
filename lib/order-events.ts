import { EventEmitter } from "events";

export interface OrderEvent {
  type: "order.paid" | "order.status" | "order.issue";
  orderId: string;
  orderNumber: string;
  branchId: string;
  status: string;
  totalAmount: string;
  itemsCount: number;
  createdAt: string;
  fulfillmentType?: string;
  tableNumber?: string | null;
}

// Single in-process bus shared across route handlers (survives dev HMR).
// NOTE: single-node only — swap for Redis/Pusher when deploying to multiple instances.
const g = globalThis as unknown as { __orderBus?: EventEmitter };
export const orderBus: EventEmitter = (g.__orderBus ??= new EventEmitter().setMaxListeners(0));

export function publishOrderEvent(event: OrderEvent) {
  orderBus.emit("order", event);
}
