/** Promo code rules shared by the browser and the server. No imports, so the discount shown is the discount charged. */

export interface PromoTerms {
  code: string;
  discountType: "PERCENT" | "FIXED";
  /** Percent (10 = 10%) or naira */
  value: number;
  /** Percent codes: the most it can take off, in naira */
  maxDiscount: number | null;
  /** The food must come to at least this much */
  minOrder: number | null;
}

/** Codes are kept in capitals without spaces: "jollof 10" and "JOLLOF10" are the same code. Null = can't be a code. */
export function normalizeCode(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const code = input.toUpperCase().replace(/\s+/g, "");
  return /^[A-Z0-9-]{3,24}$/.test(code) ? code : null;
}

/** However generous the code, at least a tenth of the food is paid for: Paystack can't take a ₦0 payment. */
const MOST_OF_FOOD = 0.9;

/**
 * What a code takes off, in whole naira. Only the food is discounted: packs and delivery cost us real money.
 * 0 when the order is below the code's minimum.
 */
export function promoDiscount(terms: Pick<PromoTerms, "discountType" | "value" | "maxDiscount" | "minOrder">, food: number): number {
  if (!(food > 0) || (terms.minOrder != null && food < terms.minOrder)) return 0;
  let off = terms.discountType === "PERCENT" ? Math.round(food * terms.value) / 100 : terms.value;
  if (terms.discountType === "PERCENT" && terms.maxDiscount != null) off = Math.min(off, terms.maxDiscount);
  return Math.max(0, Math.floor(Math.min(off, food * MOST_OF_FOOD)));
}

const money = (n: number) => `₦${n.toLocaleString("en-NG")}`;

/** "10% off, up to ₦2,000, on orders of ₦5,000 or more" */
export function describeTerms(t: Pick<PromoTerms, "discountType" | "value" | "maxDiscount" | "minOrder">): string {
  return [
    t.discountType === "PERCENT" ? `${t.value}% off` : `${money(t.value)} off`,
    t.discountType === "PERCENT" && t.maxDiscount != null ? `up to ${money(t.maxDiscount)}` : null,
    t.minOrder ? `on food worth ${money(t.minOrder)} or more` : null,
  ]
    .filter(Boolean)
    .join(", ");
}
