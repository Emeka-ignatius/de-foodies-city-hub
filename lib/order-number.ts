import { randomBytes } from "crypto";

/**
 * Order numbers double as the Paystack reference and appear in links, so they must not be guessable.
 * The old `Math.random() * 1000` suffix gave only 1,000 possibilities per millisecond. This uses 40 random bits.
 */
export function newOrderNumber(prefix: "DF" | "DF-SUB" = "DF"): string {
  return `${prefix}-${Date.now()}-${randomBytes(5).toString("hex").toUpperCase()}`;
}
