import { Role, FulfillmentStatus } from "@prisma/client";

export { Role, FulfillmentStatus };

/**
 * RBAC Order Status Transition Guard
 *
 * Enforces strict role-based accountability rules for instant order fulfillment transitions.
 * Crucially blocks manual transition from AWAITING_PAYMENT -> CONFIRMED for all roles,
 * ensuring only the payment verification webhook can confirm paid orders.
 */
export function canRoleTransitionStatus(
  role: Role,
  fromStatus: FulfillmentStatus,
  toStatus: FulfillmentStatus
): boolean {
  // The AWAITING_PAYMENT -> CONFIRMED transition is webhook-only.
  // No role — including ADMIN or SYSTEM_ADMIN — may manually trigger it.
  if (fromStatus === FulfillmentStatus.AWAITING_PAYMENT && toStatus === FulfillmentStatus.CONFIRMED) {
    return false;
  }

  // System Admins and Admins can perform all other valid manual transitions (e.g. cancellations, override progression)
  if (role === Role.SYSTEM_ADMIN || role === Role.ADMIN) {
    return true;
  }

  // Kitchen Staff can progress orders through kitchen pipeline
  if (role === Role.KITCHEN_STAFF) {
    if (fromStatus === FulfillmentStatus.CONFIRMED && toStatus === FulfillmentStatus.PREPARING) {
      return true;
    }
    if (fromStatus === FulfillmentStatus.PREPARING && toStatus === FulfillmentStatus.READY) {
      return true;
    }
    return false;
  }

  // Delivery Agents can progress orders from ready through final delivery
  if (role === Role.DELIVERY_AGENT) {
    if (fromStatus === FulfillmentStatus.READY && toStatus === FulfillmentStatus.OUT_FOR_DELIVERY) {
      return true;
    }
    if (fromStatus === FulfillmentStatus.OUT_FOR_DELIVERY && toStatus === FulfillmentStatus.DELIVERED) {
      return true;
    }
    return false;
  }

  // CUSTOMER or unauthenticated roles cannot manually alter fulfillment status
  return false;
}
