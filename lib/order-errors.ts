/**
 * Business-rule failures that a customer can understand and act on (a sold-out dish, a closed branch…).
 *
 * Server actions must RETURN these instead of throwing them: in a production build Next.js replaces the
 * message of any error thrown from a server action with a generic one, so the customer would never see the
 * real reason. Genuine bugs still throw (and are logged), the customer sees a generic message for those.
 */
export type OrderErrorCode =
  | "ITEM_SOLD_OUT"
  | "ITEM_UNAVAILABLE"
  | "ITEM_NOT_FOUND"
  | "BRANCH_CLOSED"
  /** The kitchen has closed since the customer saw the options: they should pick "cook it later" or another branch */
  | "KITCHEN_CLOSED"
  | "TABLE_REQUIRED"
  | "TABLE_UNAVAILABLE"
  | "FULFILLMENT_UNAVAILABLE"
  | "ADDRESS_NOT_LOCATED"
  | "PROMO_INVALID"
  | "INVALID_ORDER"
  | "RATE_LIMITED";

export class OrderRuleError extends Error {
  constructor(
    public readonly code: OrderErrorCode,
    message: string,
    /** The menu items to blame, so the UI can flag or remove exactly those. */
    public readonly menuItemIds: string[] = []
  ) {
    super(message);
    this.name = "OrderRuleError";
  }
}

export interface OrderFailure {
  ok: false;
  code: OrderErrorCode;
  message: string;
  menuItemIds: string[];
}

export type PaymentErrorCode = "NOT_CONFIRMED" | "AMOUNT_MISMATCH" | "UNAVAILABLE";

export interface PaymentFailure {
  success: false;
  code: PaymentErrorCode;
  message: string;
}
