import { FulfillmentStatus, PaymentStatus } from "@prisma/client";
import { db } from "./db";
import { startOfBusinessDay } from "./branch-availability";
import { sourceLabel } from "./attribution";

export const REPORT_DAYS = [7, 30, 90];

export interface ReportRow {
  name: string;
  source: string;
  orders: number;
  sales: number;
}

/**
 * Where paid orders came from. Counts the same orders as "Sales" on the Overview: paid, not cancelled, food after
 * discounts. Meal-prep deliveries are left out: they come from a subscription, not from a visit.
 */
export async function trafficReport(days: number, now = new Date()) {
  const since = new Date(startOfBusinessDay(now).getTime() - (days - 1) * 24 * 60 * 60 * 1000);
  const groups = await db.instantOrder.groupBy({
    by: ["trafficSource", "trafficCampaign"],
    where: { paymentStatus: PaymentStatus.PAID, status: { not: FulfillmentStatus.CANCELLED }, subscriptionCycleId: null, createdAt: { gte: since } },
    _count: { _all: true },
    _sum: { totalAmount: true, discount: true },
  });

  const sources = new Map<string, ReportRow>();
  const campaigns = new Map<string, ReportRow>();
  const add = (map: Map<string, ReportRow>, key: string, name: string, g: (typeof groups)[number]) => {
    const row = map.get(key) ?? { name, source: sourceLabel(g.trafficSource), orders: 0, sales: 0 };
    row.orders += g._count._all;
    row.sales += Number(g._sum.totalAmount ?? 0) - Number(g._sum.discount ?? 0);
    map.set(key, row);
  };
  for (const g of groups) {
    add(sources, g.trafficSource ?? "", sourceLabel(g.trafficSource), g);
    if (g.trafficCampaign) add(campaigns, `${g.trafficSource}|${g.trafficCampaign}`, g.trafficCampaign, g);
  }
  const bySales = (a: ReportRow, b: ReportRow) => b.sales - a.sales;
  const all = [...sources.values()].sort(bySales);
  return {
    sources: all,
    campaigns: [...campaigns.values()].sort(bySales).slice(0, 30),
    orders: all.reduce((n, r) => n + r.orders, 0),
    sales: all.reduce((n, r) => n + r.sales, 0),
  };
}

/** Lagos date and time, e.g. "2026-12-21 14:05", which sorts correctly in a spreadsheet. */
function lagosStamp(d: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Lagos", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")} ${get("hour")}:${get("minute")}`;
}

/**
 * One row per paid order in the period, for a spreadsheet: when, where from, which code, how much, and whether it was
 * the customer's first order. No names, phones or emails, so the file can be shared with whoever runs the ads.
 */
export async function ordersExport(days: number, now = new Date()) {
  const since = new Date(startOfBusinessDay(now).getTime() - (days - 1) * 24 * 60 * 60 * 1000);
  const orders = await db.instantOrder.findMany({
    where: { paymentStatus: PaymentStatus.PAID, status: { not: FulfillmentStatus.CANCELLED }, subscriptionCycleId: null, createdAt: { gte: since } },
    orderBy: { createdAt: "asc" },
    select: {
      orderNumber: true, createdAt: true, fulfillmentType: true, deliveryArea: true, status: true, userId: true, guestEmail: true,
      totalAmount: true, discount: true, deliveryFee: true, packFee: true, promoCode: true,
      trafficSource: true, trafficMedium: true, trafficCampaign: true, landingPage: true,
      branch: { select: { name: true } },
    },
  });

  // A customer's first paid order ever (not just in this period) decides "new" or "returning".
  const userIds = [...new Set(orders.map((o) => o.userId).filter((v): v is string => !!v))];
  const emails = [...new Set(orders.map((o) => (o.userId ? null : o.guestEmail)).filter((v): v is string => !!v))];
  const paid = { paymentStatus: PaymentStatus.PAID, subscriptionCycleId: null };
  const [byUser, byEmail] = await Promise.all([
    userIds.length ? db.instantOrder.groupBy({ by: ["userId"], where: { ...paid, userId: { in: userIds } }, _min: { createdAt: true } }) : [],
    emails.length ? db.instantOrder.groupBy({ by: ["guestEmail"], where: { ...paid, guestEmail: { in: emails } }, _min: { createdAt: true } }) : [],
  ]);
  const first = new Map<string, number>();
  for (const g of byUser) if (g.userId && g._min.createdAt) first.set(`u:${g.userId}`, g._min.createdAt.getTime());
  for (const g of byEmail) if (g.guestEmail && g._min.createdAt) first.set(`e:${g.guestEmail}`, g._min.createdAt.getTime());

  return orders.map((o) => {
    const food = Number(o.totalAmount);
    const discount = Number(o.discount ?? 0);
    const key = o.userId ? `u:${o.userId}` : o.guestEmail ? `e:${o.guestEmail}` : "";
    const firstAt = first.get(key);
    return {
      date: lagosStamp(o.createdAt),
      orderNumber: o.orderNumber,
      branch: o.branch.name,
      type: o.fulfillmentType,
      area: o.deliveryArea ?? "",
      source: sourceLabel(o.trafficSource),
      medium: o.trafficMedium ?? "",
      campaign: o.trafficCampaign ?? "",
      landingPage: o.landingPage ?? "",
      code: o.promoCode ?? "",
      food,
      discount,
      foodAfterDiscount: food - discount,
      deliveryFee: Number(o.deliveryFee ?? 0),
      packFee: Number(o.packFee ?? 0),
      customer: !key ? "" : firstAt === undefined || firstAt >= o.createdAt.getTime() ? "New" : "Returning",
      status: o.status,
    };
  });
}
