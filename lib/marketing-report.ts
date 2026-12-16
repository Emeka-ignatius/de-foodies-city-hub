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
