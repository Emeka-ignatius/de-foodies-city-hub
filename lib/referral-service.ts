import { randomInt } from "crypto";
import { FulfillmentStatus, PaymentStatus, Prisma } from "@prisma/client";
import { db } from "./db";
import { appUrl } from "./mail";
import { taggedLink } from "./attribution";
import type { ReferralSettingsInput } from "./schemas/promo";

/**
 * "Give ₦500, get ₦500". A customer who has ordered gets their own code. A friend's FIRST order with it is cheaper, and
 * once that order is delivered the customer is emailed a one-time code for their next order.
 * Codes belong to an email address, so guests have one too, and it carries over if they sign up later.
 */

export const REFERRAL_DEFAULTS: ReferralSettingsInput = { enabled: false, friendAmount: 500, rewardAmount: 500, minOrder: 3000, rewardDays: 60 };

const DONE: Prisma.InstantOrderWhereInput = { paymentStatus: PaymentStatus.PAID, status: { not: FulfillmentStatus.CANCELLED } };

/** Any problem reading it means OFF: we never promise money by accident. */
export async function getReferralSettings(): Promise<ReferralSettingsInput> {
  try {
    const s = await db.referralSettings.findUnique({ where: { id: "default" } });
    return s ? { enabled: s.enabled, friendAmount: s.friendAmount, rewardAmount: s.rewardAmount, minOrder: s.minOrder, rewardDays: s.rewardDays } : REFERRAL_DEFAULTS;
  } catch {
    return REFERRAL_DEFAULTS;
  }
}

export async function saveReferralSettings(adminId: string, s: ReferralSettingsInput) {
  const data = { ...s, updatedById: adminId };
  await db.referralSettings.upsert({ where: { id: "default" }, create: { id: "default", ...data }, update: data });
}

/** No 0/O, 1/I/L: people read these out over the phone. */
const LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const randomPart = (n: number) => Array.from({ length: n }, () => LETTERS[randomInt(LETTERS.length)]).join("");

/** First name + 4 random characters, e.g. ADA7K2P */
export function newReferralCode(name?: string | null): string {
  const first = ((name ?? "").trim().split(/\s+/)[0] ?? "").normalize("NFD").replace(/[^A-Za-z]/g, "").toUpperCase().slice(0, 10);
  return `${first.length >= 2 ? first : "FOODIE"}${randomPart(4)}`;
}

const isDuplicate = (err: unknown) => err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002";

/** The customer's own code, made the first time it's needed. Safe to call from two places at once. */
async function ownCode(email: string, name?: string | null): Promise<string | null> {
  const ownerKey = `referral:${email}`;
  for (let attempt = 0; attempt < 5; attempt++) {
    const have = await db.promoCode.findUnique({ where: { ownerKey }, select: { code: true, isActive: true } });
    if (have) return have.isActive ? have.code : null;
    try {
      // The amount is a placeholder: a referral code always follows the current ReferralSettings.
      const made = await db.promoCode.create({
        data: { code: newReferralCode(name), kind: "REFERRAL", discountType: "FIXED", value: 0, firstOrderOnly: true, ownerEmail: email, ownerKey },
      });
      return made.code;
    } catch (err) {
      if (!isDuplicate(err)) throw err; // same random code, or made a moment ago elsewhere: look again
    }
  }
  return null;
}

export interface ReferralOffer {
  code: string;
  link: string;
  friendAmount: number;
  rewardAmount: number;
  minOrder: number;
}

/** What to show a customer who has ordered. Null when the offer is off or something goes wrong. */
export async function referralOfferFor(email: string | null | undefined, name?: string | null): Promise<ReferralOffer | null> {
  try {
    if (!email) return null;
    const s = await getReferralSettings();
    if (!s.enabled) return null;
    const code = await ownCode(email.toLowerCase(), name);
    if (!code) return null;
    return {
      code,
      link: taggedLink(appUrl(), { source: "referral", medium: "friend", code }),
      friendAmount: s.friendAmount,
      rewardAmount: s.rewardAmount,
      minOrder: s.minOrder,
    };
  } catch (err) {
    console.error("[referral] couldn't prepare the offer:", err);
    return null;
  }
}

/**
 * The offer for the customer behind a paid order (used on the tracking page once it's delivered, and in the last
 * WhatsApp message staff send). Works for guests too: codes belong to the email address.
 */
export async function referralOfferForOrder(orderNumber: string): Promise<ReferralOffer | null> {
  try {
    const o = await db.instantOrder.findUnique({
      where: { orderNumber },
      select: { paymentStatus: true, guestEmail: true, guestName: true, user: { select: { email: true, name: true } } },
    });
    if (!o || o.paymentStatus !== PaymentStatus.PAID) return null;
    const email = o.guestEmail ?? o.user?.email;
    // Pre-orders made before launch carry a placeholder address, not the customer's real one.
    if (!email || email.endsWith("@preorder.defoodiescityhub.com")) return null;
    return await referralOfferFor(email, o.guestName ?? o.user?.name);
  } catch (err) {
    console.error("[referral] couldn't load the offer for an order:", err);
    return null;
  }
}

/** The words friends see, shared by the card, the emails and WhatsApp. */
export function referralShareText(offer: Pick<ReferralOffer, "code" | "link" | "friendAmount">): string {
  return `I order my food from De-Foodies City Hub. Get ₦${offer.friendAmount.toLocaleString("en-NG")} off your first order with my code ${offer.code}: ${offer.link}`;
}

/** For "My Orders": the offer (only once they've paid for an order) and any thank-you codes not used yet. */
export async function myReferrals(user: { id: string; email?: string | null; name?: string | null }) {
  const nothing = { offer: null as ReferralOffer | null, rewards: [] as { code: string; amount: number; minOrder: number | null; endsAt: string }[] };
  const email = user.email?.toLowerCase();
  if (!email) return nothing;
  try {
    const [paid, rewards] = await Promise.all([
      db.instantOrder.count({ where: { AND: [DONE, { userId: user.id }] } }),
      db.promoCode.findMany({
        where: { kind: "REWARD", ownerEmail: email, isActive: true, endsAt: { gte: new Date() }, orders: { none: DONE } },
        orderBy: { endsAt: "asc" },
        take: 20,
      }),
    ]);
    return {
      offer: paid > 0 ? await referralOfferFor(email, user.name) : null,
      rewards: rewards.map((r) => ({ code: r.code, amount: Number(r.value), minOrder: r.minOrder ? Number(r.minOrder) : null, endsAt: r.endsAt!.toISOString() })),
    };
  } catch (err) {
    console.error("[referral] couldn't load a customer's codes:", err);
    return nothing; // their order list must still open
  }
}

/**
 * Call when an order is delivered. If a friend's referral code was used, its owner gets one thank-you code and an email.
 * Waiting for delivery means a cancelled, refunded order never earns anything. Safe to call twice; never throws.
 */
export async function rewardReferrer(orderId: string): Promise<boolean> {
  try {
    const o = await db.instantOrder.findUnique({
      where: { id: orderId },
      select: { id: true, paymentStatus: true, promo: { select: { kind: true, ownerEmail: true } } },
    });
    if (!o || o.paymentStatus !== PaymentStatus.PAID || o.promo?.kind !== "REFERRAL" || !o.promo.ownerEmail) return false;

    // Paid out even if the offer was switched off since: the friend's order was placed while it was on.
    const s = await getReferralSettings();
    const endsAt = new Date(Date.now() + s.rewardDays * 24 * 60 * 60 * 1000);
    const code = `THANKS${randomPart(8)}`;
    try {
      await db.promoCode.create({
        data: {
          code,
          kind: "REWARD",
          discountType: "FIXED",
          value: s.rewardAmount,
          minOrder: s.minOrder || null,
          maxUses: 1,
          endsAt,
          ownerEmail: o.promo.ownerEmail,
          ownerKey: `reward:${o.id}`,
        },
      });
    } catch (err) {
      if (isDuplicate(err)) return false; // already rewarded
      throw err;
    }
    const { emailReferralReward } = await import("./order-emails");
    await emailReferralReward(o.promo.ownerEmail, { code, amount: s.rewardAmount, minOrder: s.minOrder, endsAt, orderId: o.id });
    return true;
  } catch (err) {
    console.error("[referral] couldn't reward the referrer:", err);
    return false;
  }
}

/** Headline numbers and the customers whose friends order the most. */
export async function referralReport() {
  const [friends, rewardsGiven, rewardsUsed, byCode] = await Promise.all([
    db.instantOrder.aggregate({ where: { ...DONE, promo: { is: { kind: "REFERRAL" } } }, _count: { _all: true }, _sum: { totalAmount: true, discount: true } }),
    db.promoCode.count({ where: { kind: "REWARD" } }),
    db.instantOrder.aggregate({ where: { ...DONE, promo: { is: { kind: "REWARD" } } }, _count: { _all: true }, _sum: { discount: true } }),
    db.instantOrder.groupBy({ by: ["promoCodeId"], where: { ...DONE, promo: { is: { kind: "REFERRAL" } } }, _count: { _all: true }, orderBy: { _count: { promoCodeId: "desc" } }, take: 10 }),
  ]);
  const owners = await db.promoCode.findMany({
    where: { id: { in: byCode.map((t) => t.promoCodeId).filter((x): x is string => !!x) } },
    select: { id: true, code: true, ownerEmail: true, isActive: true },
  });
  const friendDiscount = Number(friends._sum.discount ?? 0);
  return {
    friendOrders: friends._count._all,
    friendSales: Number(friends._sum.totalAmount ?? 0) - friendDiscount,
    givenAway: friendDiscount + Number(rewardsUsed._sum.discount ?? 0),
    rewardsGiven,
    rewardsUsed: rewardsUsed._count._all,
    top: byCode.flatMap((t) => {
      const owner = owners.find((o) => o.id === t.promoCodeId);
      return owner ? [{ id: owner.id, code: owner.code, email: owner.ownerEmail ?? "", isActive: owner.isActive, friends: t._count._all }] : [];
    }),
  };
}
