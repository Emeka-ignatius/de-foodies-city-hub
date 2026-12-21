import { FulfillmentStatus, PaymentStatus, Prisma } from "@prisma/client";
import { db } from "./db";
import { OrderRuleError } from "./order-errors";
import { UserFacingError } from "./action-result";
import { normalizeCode, promoDiscount, type PromoTerms } from "./promo-terms";
import type { PromoInput } from "./schemas/promo";

type Db = typeof db | Prisma.TransactionClient;

/** Who is ordering. Any one match counts as the same person, so a new email with the same phone isn't a new customer. */
export interface PromoCustomer {
  userId?: string | null;
  email?: string | null;
  phone?: string | null;
}

/** An unpaid order holds its use of a limited code for this long, then the use is free for someone else. */
const HOLD_MS = 30 * 60 * 1000;

const refuse = (message: string) => new OrderRuleError("PROMO_INVALID", message);
const naira = (n: number) => `₦${n.toLocaleString("en-NG")}`;
const num = (d: { toString(): string } | null | undefined) => (d == null ? null : Number(d.toString()));

/** Every order this person has placed, by account, email or phone. Null when we don't know who they are yet. */
function ordersOf(c: PromoCustomer): Prisma.InstantOrderWhereInput | null {
  const email = c.email?.trim().toLowerCase();
  const or: Prisma.InstantOrderWhereInput[] = [
    ...(c.userId ? [{ userId: c.userId }] : []),
    ...(email ? [{ guestEmail: email }, { user: { is: { email } } }] : []),
    ...(c.phone ? [{ guestPhone: c.phone }] : []),
  ];
  return or.length ? { OR: or } : null;
}

/** Paid and not cancelled: the only orders that use a code up for good. */
const COUNTS: Prisma.InstantOrderWhereInput = { paymentStatus: PaymentStatus.PAID, status: { not: FulfillmentStatus.CANCELLED } };
const UNPAID: Prisma.InstantOrderWhereInput = { paymentStatus: PaymentStatus.PENDING, status: FulfillmentStatus.AWAITING_PAYMENT };

/**
 * Checks everything about a code except the order's size, and returns its terms. Throws a message the customer can act
 * on. Unknown, paused and not-yet-started codes all read the same, so nobody can fish for upcoming offers.
 */
async function checkCode(client: Db, input: string, customer: PromoCustomer, now: Date) {
  const code = normalizeCode(input);
  const row = code ? await client.promoCode.findUnique({ where: { code } }) : null;
  if (!row || !row.isActive || (row.startsAt && row.startsAt > now)) throw refuse("That code isn't valid. Check the spelling and try again.");
  if (row.endsAt && row.endsAt < now) throw refuse(`The code ${row.code} has ended.`);

  let terms: PromoTerms = {
    code: row.code,
    discountType: row.discountType,
    value: Number(row.value.toString()),
    maxDiscount: num(row.maxDiscount),
    minOrder: num(row.minOrder),
  };
  let { firstOrderOnly, perCustomer } = row;

  if (row.kind === "REFERRAL") {
    const s = await client.referralSettings.findUnique({ where: { id: "default" } });
    if (!s?.enabled) throw refuse("Referral codes aren't running right now.");
    if (row.ownerEmail && row.ownerEmail === customer.email?.trim().toLowerCase()) throw refuse("That's your own referral code. Share it with a friend to earn your reward.");
    terms = { code: row.code, discountType: "FIXED", value: s.friendAmount, maxDiscount: null, minOrder: s.minOrder || null };
    firstOrderOnly = true;
    perCustomer = 1;
  }

  const mine = ordersOf(customer);
  if (mine && firstOrderOnly && (await client.instantOrder.count({ where: { AND: [mine, COUNTS] } })) > 0) {
    throw refuse(`The code ${row.code} is only for a first order.`);
  }
  if (mine && perCustomer != null && (await client.instantOrder.count({ where: { AND: [mine, COUNTS, { promoCodeId: row.id }] } })) >= perCustomer) {
    throw refuse(perCustomer === 1 ? `You've already used the code ${row.code}.` : `You've used the code ${row.code} as many times as it allows.`);
  }
  if (row.maxUses != null) {
    const [paid, held, mineHeld] = await Promise.all([
      client.instantOrder.count({ where: { AND: [COUNTS, { promoCodeId: row.id }] } }),
      client.instantOrder.count({ where: { AND: [UNPAID, { promoCodeId: row.id, createdAt: { gte: new Date(now.getTime() - HOLD_MS) } }] } }),
      // This person's own unpaid try doesn't stand in their way: it is replaced when they order again.
      mine ? client.instantOrder.count({ where: { AND: [mine, UNPAID, { promoCodeId: row.id, createdAt: { gte: new Date(now.getTime() - HOLD_MS) } }] } }) : 0,
    ]);
    if (paid + held - mineHeld >= row.maxUses) throw refuse(row.maxUses === 1 ? `The code ${row.code} has already been used.` : `The code ${row.code} has been fully used up.`);
  }
  return { id: row.id, terms };
}

/** For the checkout field: is this code good for this person? Nothing is held or saved. */
export async function previewPromo(code: string, customer: PromoCustomer, now = new Date()): Promise<PromoTerms> {
  return (await checkCode(db, code, customer, now)).terms;
}

/**
 * Takes the code for an order being created. Must run inside the order's transaction: touching the row first locks it,
 * so two customers reaching for the last use are checked one after the other.
 *
 * The same person's earlier UNPAID orders with a code are cancelled, so opening several checkouts can't stack
 * discounts. If one of those is paid anyway, markOrderPaid already refunds it.
 */
export async function claimPromo(tx: Prisma.TransactionClient, opts: { code: string; food: number; customer: PromoCustomer }, now = new Date()) {
  const code = normalizeCode(opts.code);
  if (!code) throw refuse("That code isn't valid. Check the spelling and try again.");
  await tx.promoCode.updateMany({ where: { code }, data: { lastUsedAt: now } });

  const { id, terms } = await checkCode(tx, code, opts.customer, now);
  if (terms.minOrder != null && opts.food < terms.minOrder) {
    throw refuse(`The code ${terms.code} needs food worth ${naira(terms.minOrder)} or more. Your food comes to ${naira(opts.food)}.`);
  }
  const discount = promoDiscount(terms, opts.food);
  if (discount <= 0) throw refuse(`The code ${terms.code} doesn't take anything off this order.`);

  const mine = ordersOf(opts.customer);
  if (mine) {
    await tx.instantOrder.updateMany({ where: { AND: [mine, UNPAID, { promoCodeId: { not: null } }] }, data: { status: FulfillmentStatus.CANCELLED } });
  }
  return { id, code: terms.code, discount };
}

// ───────────────────────────── admin ─────────────────────────────

/** Admins pick days; Lagos has no daylight saving, so a day always runs midnight to midnight at +01:00. */
const dayStart = (d: string | null) => (d ? new Date(`${d}T00:00:00+01:00`) : null);
const dayEnd = (d: string | null) => (d ? new Date(`${d}T23:59:59.999+01:00`) : null);
const lagosDay = (d: Date | null) => (d ? new Date(d.getTime() + 60 * 60 * 1000).toISOString().slice(0, 10) : null);

function toColumns(p: PromoInput) {
  return {
    note: p.note || null,
    discountType: p.discountType,
    value: p.value,
    maxDiscount: p.discountType === "PERCENT" ? p.maxDiscount : null,
    minOrder: p.minOrder,
    startsAt: dayStart(p.startsOn),
    endsAt: dayEnd(p.endsOn),
    maxUses: p.maxUses,
    perCustomer: p.perCustomer,
    firstOrderOnly: p.firstOrderOnly,
  };
}

export async function createPromo(adminId: string, p: PromoInput) {
  try {
    const row = await db.promoCode.create({ data: { code: p.code, ...toColumns(p), createdById: adminId } });
    return { code: row.code };
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") throw new UserFacingError(`The code ${p.code} already exists. Choose another.`);
    throw err;
  }
}

/** Everything but the code itself can change. Orders already placed keep the discount they were given. */
export async function updatePromo(id: string, p: PromoInput) {
  const res = await db.promoCode.updateMany({ where: { id, kind: "PROMO" }, data: toColumns(p) });
  if (res.count === 0) throw new UserFacingError("That code no longer exists.");
}

export async function setPromoActive(id: string, isActive: boolean) {
  const res = await db.promoCode.updateMany({ where: { id }, data: { isActive } });
  if (res.count === 0) throw new UserFacingError("That code no longer exists.");
}

/** Only for codes on no order at all; a used one is paused instead, so its results stay in the report. */
export async function deletePromo(id: string) {
  const res = await db.promoCode.deleteMany({ where: { id, kind: "PROMO", orders: { none: {} } } });
  if (res.count === 0) throw new UserFacingError("This code is on an order, so it can't be deleted. Pause it instead.");
}

export type PromoState = "paused" | "ended" | "scheduled" | "used up" | "live";

export function promoState(r: { isActive: boolean; startsAt: Date | null; endsAt: Date | null; maxUses: number | null }, uses: number, now: Date): PromoState {
  if (!r.isActive) return "paused";
  if (r.endsAt && r.endsAt < now) return "ended";
  if (r.startsAt && r.startsAt > now) return "scheduled";
  if (r.maxUses != null && uses >= r.maxUses) return "used up";
  return "live";
}

/** Where each code stands right now (homepage slides hide when theirs isn't live). */
export async function promoStates(ids: string[], now = new Date()) {
  const out = new Map<string, { code: string; state: PromoState; endsAt: Date | null }>();
  if (ids.length === 0) return out;
  const [rows, used] = await Promise.all([
    db.promoCode.findMany({ where: { id: { in: ids } }, select: { id: true, code: true, isActive: true, startsAt: true, endsAt: true, maxUses: true } }),
    db.instantOrder.groupBy({ by: ["promoCodeId"], where: { ...COUNTS, promoCodeId: { in: ids } }, _count: { _all: true } }),
  ]);
  for (const r of rows) {
    const uses = used.find((u) => u.promoCodeId === r.id)?._count._all ?? 0;
    out.set(r.id, { code: r.code, state: promoState(r, uses, now), endsAt: r.endsAt });
  }
  return out;
}

/** The admin's codes, newest first, with what each one brought in (paid, not cancelled). */
export async function listPromos(now = new Date()) {
  const rows = await db.promoCode.findMany({ where: { kind: "PROMO" }, orderBy: { createdAt: "desc" }, take: 200, include: { _count: { select: { orders: true } } } });
  const stats = rows.length
    ? await db.instantOrder.groupBy({ by: ["promoCodeId"], where: { ...COUNTS, promoCodeId: { in: rows.map((r) => r.id) } }, _count: { _all: true }, _sum: { totalAmount: true, discount: true } })
    : [];
  return rows.map((r) => {
    const s = stats.find((x) => x.promoCodeId === r.id);
    const uses = s?._count._all ?? 0;
    const given = Number(s?._sum.discount ?? 0);
    const state = promoState(r, uses, now);
    return {
      id: r.id,
      code: r.code,
      note: r.note ?? "",
      discountType: r.discountType as "PERCENT" | "FIXED",
      value: Number(r.value),
      maxDiscount: num(r.maxDiscount),
      minOrder: num(r.minOrder),
      startsOn: lagosDay(r.startsAt),
      endsOn: lagosDay(r.endsAt),
      maxUses: r.maxUses,
      perCustomer: r.perCustomer,
      firstOrderOnly: r.firstOrderOnly,
      isActive: r.isActive,
      state,
      uses,
      given,
      sales: Number(s?._sum.totalAmount ?? 0) - given,
      canDelete: r._count.orders === 0,
    };
  });
}
export type AdminPromo = Awaited<ReturnType<typeof listPromos>>[number];
