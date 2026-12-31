import { normalizePhone } from "./whatsapp";

/**
 * Win-back list: past customers who said yes to marketing and have paid before. Pure logic, no database, so the
 * rules (who may appear, who is merged, which segment) are easy to test. lib/win-back-service.ts feeds it.
 */

export const SEGMENTS = ["all", "lapsed14", "lapsed30", "oneTime", "bigSpenders"] as const;
export type Segment = (typeof SEGMENTS)[number];

export const SEGMENT_LABEL: Record<Segment, string> = {
  all: "Everyone",
  lapsed14: "Haven't ordered in 14+ days",
  lapsed30: "30+ days",
  oneTime: "One-time buyers",
  bigSpenders: "Big spenders",
};

export function parseSegment(v: string | null | undefined): Segment {
  return (SEGMENTS as readonly string[]).includes(v ?? "") ? (v as Segment) : "all";
}

/** One PAID order, with the consent that applies to it. */
export interface OrderFact {
  userId: string | null;
  /** The box ticked at checkout on this order (what counts for a guest) */
  orderConsent: boolean;
  /** The account's current setting (what counts for a signed-in customer) */
  userConsent: boolean;
  name: string | null;
  phone: string | null;
  email: string | null;
  /** What the customer paid, in naira */
  total: number;
  at: Date;
  items: { name: string; quantity: number }[];
}

export interface WinBackCustomer {
  name: string;
  /** International digits, or null when we only have an email */
  phone: string | null;
  email: string | null;
  paidOrders: number;
  totalSpent: number;
  lastOrderAt: Date;
  daysSince: number;
  /** The most-ordered dish across their orders */
  favouriteItem: string | null;
  /** The main dish of their latest order */
  lastDish: string | null;
}

/** A signed-in customer's own account setting wins; a guest's is the box they ticked on that order. */
export function isConsenting(o: Pick<OrderFact, "userId" | "orderConsent" | "userConsent">): boolean {
  return o.userId ? o.userConsent : o.orderConsent;
}

const emailKey = (e: string | null) => (e?.trim() ? e.trim().toLowerCase() : null);

/**
 * Groups orders into people. The same person can appear as an account and as guest orders, or under two spellings of
 * a phone number, so orders that share a phone (normalised) or an email are merged into one customer.
 * Only consenting orders are ever read: everything else is dropped before grouping.
 */
export function buildCustomers(facts: OrderFact[], now: Date = new Date()): WinBackCustomer[] {
  const orders = facts
    .filter(isConsenting)
    .map((o) => ({ ...o, phoneKey: o.phone ? normalizePhone(o.phone) : null, emailKey: emailKey(o.email) }))
    .filter((o) => o.phoneKey || o.emailKey); // no way to reach them

  // union-find over order indexes, joined by phone or email
  const parent = orders.map((_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const seen = new Map<string, number>();
  orders.forEach((o, i) => {
    for (const key of [o.phoneKey && `p:${o.phoneKey}`, o.emailKey && `e:${o.emailKey}`]) {
      if (!key) continue;
      const j = seen.get(key);
      if (j === undefined) seen.set(key, i);
      else parent[find(i)] = find(j);
    }
  });

  const groups = new Map<number, typeof orders>();
  orders.forEach((o, i) => {
    const r = find(i);
    groups.set(r, [...(groups.get(r) ?? []), o]);
  });

  const customers: WinBackCustomer[] = [];
  for (const g of groups.values()) {
    const byNewest = [...g].sort((a, b) => b.at.getTime() - a.at.getTime());
    const last = byNewest[0];
    const qty = new Map<string, number>();
    for (const o of g) for (const it of o.items) qty.set(it.name, (qty.get(it.name) ?? 0) + it.quantity);
    const favourite = [...qty.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
    const lastDish = [...last.items].sort((a, b) => b.quantity - a.quantity)[0]?.name ?? null;
    customers.push({
      name: byNewest.find((o) => o.name?.trim())?.name?.trim() ?? "Customer",
      phone: byNewest.find((o) => o.phoneKey)?.phoneKey ?? null,
      email: byNewest.find((o) => o.emailKey)?.emailKey ?? null,
      paidOrders: g.length,
      totalSpent: Math.round(g.reduce((s, o) => s + o.total, 0) * 100) / 100,
      lastOrderAt: last.at,
      daysSince: Math.max(0, Math.floor((now.getTime() - last.at.getTime()) / 86_400_000)),
      favouriteItem: favourite,
      lastDish,
    });
  }
  return customers.sort((a, b) => b.lastOrderAt.getTime() - a.lastOrderAt.getTime());
}

/** The spend a customer needs to count as a "big spender": the top fifth of the list (never zero). */
export function bigSpenderCutoff(customers: WinBackCustomer[]): number {
  if (!customers.length) return Infinity;
  const spends = customers.map((c) => c.totalSpent).sort((a, b) => b - a);
  const idx = Math.max(0, Math.ceil(customers.length * 0.2) - 1);
  return Math.max(spends[idx], 0.01);
}

export function inSegment(c: WinBackCustomer, seg: Segment, cutoff: number): boolean {
  switch (seg) {
    case "lapsed14":
      return c.daysSince >= 14;
    case "lapsed30":
      return c.daysSince >= 30;
    case "oneTime":
      return c.paidOrders === 1;
    case "bigSpenders":
      return c.totalSpent >= cutoff;
    default:
      return true;
  }
}

export function filterSegment(customers: WinBackCustomer[], seg: Segment): WinBackCustomer[] {
  const cutoff = bigSpenderCutoff(customers); // measured against everyone, not just the chip's subset
  return customers.filter((c) => inSegment(c, seg, cutoff));
}

export function segmentCounts(customers: WinBackCustomer[]): Record<Segment, number> {
  return Object.fromEntries(SEGMENTS.map((s) => [s, filterSegment(customers, s).length])) as Record<Segment, number>;
}
