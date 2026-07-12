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
