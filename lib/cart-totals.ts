import { TAX_RATE, packCharge } from "../constants/pricing";

export interface CartTotals {
  food: number;
  packs: number;
  vat: number;
  /** Null until the customer has priced their address */
  delivery: number | null;
  /** True when this is delivery but the address hasn't been priced yet, so `total` is missing the delivery fee */
  deliveryPending: boolean;
  total: number;
}

/**
 * What the cart shows before checkout. Same arithmetic as the server (lib/pricing.ts computePayable) and the checkout
 * panel: VAT is on the food only, rounded to the kobo, and packs and delivery come on top.
 */
export function cartTotals(
  lines: { pack?: number | null; quantity: number }[],
  food: number,
  delivery: number | null,
  fulfillmentType: "DELIVERY" | "PICKUP" | "DINE_IN" = "DELIVERY"
): CartTotals {
  const packs = packCharge(lines, fulfillmentType);
  const vat = Math.round(food * TAX_RATE * 100) / 100;
  const fee = fulfillmentType === "DELIVERY" ? delivery : 0;
  return {
    food,
    packs,
    vat,
    delivery: fee,
    deliveryPending: fulfillmentType === "DELIVERY" && fee === null,
    total: Math.round((food + packs + vat + (fee ?? 0)) * 100) / 100,
  };
}
