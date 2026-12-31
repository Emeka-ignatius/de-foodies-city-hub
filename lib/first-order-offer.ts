import { FulfillmentStatus, PaymentStatus } from "@prisma/client";
import { db } from "./db";
import { promoStates, type PromoState } from "./promo-service";
import { shortDate } from "./homepage-promo-rules";
import { describeTerms, normalizeCode } from "./promo-terms";

/**
 * The "first order offer" shown on the homepage and in the welcome email. There is no separate switch: it is whatever
 * promo code the admin has made with "Only for a customer's first order" ticked and that is live right now.
 * (Referral and reward codes are other kinds and never count.) Pausing the code or reaching its end date removes the
 * offer everywhere by itself.
 */

export interface FirstOrderOffer {
  /** Capitals, ready to put in a link */
  code: string;
  /** "₦1,000 off, on food worth ₦5,000 or more" */
  description: string;
  /** "31 Dec" when the code has an end date */
  endsLabel: string | null;
}

export interface OfferRow {
  id: string;
  code: string;
  kind: string;
  firstOrderOnly: boolean;
  discountType: "PERCENT" | "FIXED";
  value: number;
  maxDiscount: number | null;
  minOrder: number | null;
  endsAt: Date | null;
  createdAt: Date;
}

/** From the candidate codes, the newest one that is first-order-only and live. Null when there isn't one. */
export function pickFirstOrderOffer(rows: OfferRow[], states: Map<string, { state: PromoState }>): FirstOrderOffer | null {
  const row = rows
    .filter((r) => r.kind === "PROMO" && r.firstOrderOnly && states.get(r.id)?.state === "live" && normalizeCode(r.code) === r.code)
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0];
  if (!row) return null;
  return {
    code: row.code,
    description: describeTerms(row),
    endsLabel: row.endsAt ? shortDate(row.endsAt) : null,
  };
}

/** Never throws: any problem means "no offer", so a database hiccup can't break the homepage or the welcome email. */
export async function getFirstOrderOffer(now = new Date()): Promise<FirstOrderOffer | null> {
  try {
    const found = await db.promoCode.findMany({
      where: { kind: "PROMO", firstOrderOnly: true, isActive: true },
      orderBy: { createdAt: "desc" },
      take: 20,
    });
    if (found.length === 0) return null;
    const rows: OfferRow[] = found.map((r) => ({
      id: r.id,
      code: r.code,
      kind: r.kind,
      firstOrderOnly: r.firstOrderOnly,
      discountType: r.discountType,
      value: Number(r.value.toString()),
      maxDiscount: r.maxDiscount == null ? null : Number(r.maxDiscount.toString()),
      minOrder: r.minOrder == null ? null : Number(r.minOrder.toString()),
      endsAt: r.endsAt,
      createdAt: r.createdAt,
    }));
    return pickFirstOrderOffer(rows, await promoStates(rows.map((r) => r.id), now));
  } catch (err) {
    console.error("[first-order-offer] couldn't load:", err);
    return null;
  }
}

/** A signed-in customer with a paid order is no longer "first order": hide the offer from them. Errors mean "not yet". */
export async function hasPaidOrder(who: { userId?: string | null; email?: string | null }): Promise<boolean> {
  const email = who.email?.trim().toLowerCase();
  const or = [...(who.userId ? [{ userId: who.userId }] : []), ...(email ? [{ guestEmail: email }] : [])];
  if (or.length === 0) return false;
  try {
    const n = await db.instantOrder.count({ where: { OR: or, paymentStatus: PaymentStatus.PAID, status: { not: FulfillmentStatus.CANCELLED } } });
    return n > 0;
  } catch {
    return false;
  }
}

/** Where the offer's button goes: the homepage menu, which saves the code and applies it at checkout. */
export const offerLink = (code: string) => `/?code=${encodeURIComponent(code)}`;
