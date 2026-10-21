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

export const DELIVERY_FEE_NAIRA = 1500;
export const TAX_RATE = 0.075;

/**
 * Authoritative amount the customer pays: items subtotal + delivery fee + tax on the subtotal.
 * Used to build the Paystack charge and to validate the amount Paystack reports as paid.
 */
export function computePayable(subtotal: string, fulfillmentType: string) {
  const sub = new Prisma.Decimal(subtotal);
  const deliveryFee = new Prisma.Decimal(fulfillmentType === "DELIVERY" ? DELIVERY_FEE_NAIRA : 0);
  const tax = sub.mul(TAX_RATE).toDecimalPlaces(2);
  const total = sub.add(deliveryFee).add(tax);
  return {
    subtotal: sub.toFixed(2),
    deliveryFee: deliveryFee.toFixed(2),
    tax: tax.toFixed(2),
    total: total.toFixed(2),
    totalKobo: total.mul(100).toDecimalPlaces(0).toNumber(),
  };
}
