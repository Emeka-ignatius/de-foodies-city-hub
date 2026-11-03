import { Role, FulfillmentStatus, FulfillmentType } from "@prisma/client";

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
  toStatus: FulfillmentStatus,
  /** Needed to know whether the kitchen may complete the order itself (pickup / dine-in). Unknown = treated as delivery. */
  fulfillmentType?: FulfillmentType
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
    // Nobody else handles a pickup or dine-in order once it is ready, so the kitchen hands it over (collected / served).
    // Delivery orders still go through a delivery agent.
    if (
      fromStatus === FulfillmentStatus.READY &&
      toStatus === FulfillmentStatus.DELIVERED &&
      fulfillmentType !== undefined &&
      fulfillmentType !== FulfillmentType.DELIVERY
    ) {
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
