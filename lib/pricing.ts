import { Prisma } from "@prisma/client";

export interface LineItemPriceInput {
  basePrice: string;
  quantity: number;
  selectedModifiers: { priceDelta: string }[];
}

/**
 * Calculates exact server-side order total using arbitrary-precision Decimal arithmetic.
 * Never relies on JavaScript floating-point numbers.
 */
export function calculateOrderTotal(items: LineItemPriceInput[]): string {
  let sum = new Prisma.Decimal(0);
  for (const item of items) {
    let unitPrice = new Prisma.Decimal(item.basePrice);
    for (const mod of item.selectedModifiers) {
      unitPrice = unitPrice.add(new Prisma.Decimal(mod.priceDelta));
    }
    sum = sum.add(unitPrice.mul(item.quantity));
  }
  return sum.toFixed(2);
}

import { DELIVERY_FEE_NAIRA, TAX_RATE, TAKEAWAY_PACK_NAIRA, SALAD_PACK_NAIRA, dishPack, packCharge } from "../constants/pricing";

export { DELIVERY_FEE_NAIRA, TAX_RATE, TAKEAWAY_PACK_NAIRA, SALAD_PACK_NAIRA, dishPack, packCharge };

/**
 * Authoritative amount the customer pays: items subtotal + takeaway packs + delivery fee + tax on the subtotal.
 * Used to build the Paystack charge and to validate the amount Paystack reports as paid.
 * `deliveryFee` is the fee saved on the order; when it's missing (older orders) the standard fee applies.
 * `packFee` is the pack charge saved on the order (none on orders from before packs were charged).
 * `savedDiscount` is the promo discount saved on the order: it comes off the food, and VAT is charged on what's left.
 * VAT is on the food only, never on packs or delivery.
 */
export function computePayable(
  subtotal: string,
  fulfillmentType: string,
  savedDeliveryFee?: { toString(): string } | number | null,
  savedPackFee?: { toString(): string } | number | null,
  savedDiscount?: { toString(): string } | number | null
) {
  const sub = new Prisma.Decimal(subtotal);
  const fee = fulfillmentType !== "DELIVERY" ? 0 : savedDeliveryFee != null ? savedDeliveryFee.toString() : DELIVERY_FEE_NAIRA;
  const deliveryFee = new Prisma.Decimal(fee);
  const packFee = new Prisma.Decimal(savedPackFee != null ? savedPackFee.toString() : 0);
  const discount = Prisma.Decimal.min(sub, Prisma.Decimal.max(0, savedDiscount != null ? savedDiscount.toString() : 0));
  const food = sub.sub(discount);
  const tax = food.mul(TAX_RATE).toDecimalPlaces(2);
  const total = food.add(packFee).add(deliveryFee).add(tax);
  return {
    subtotal: sub.toFixed(2),
    discount: discount.toFixed(2),
    packFee: packFee.toFixed(2),
    deliveryFee: deliveryFee.toFixed(2),
    tax: tax.toFixed(2),
    total: total.toFixed(2),
    totalKobo: total.mul(100).toDecimalPlaces(0).toNumber(),
  };
}
