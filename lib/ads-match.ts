import type { MetaCampaignRow } from "./meta-ads";
import type { ReportRow } from "./marketing-report";

export interface MatchedCampaign extends MetaCampaignRow {
  ourOrders: number;
  ourSales: number;
}

/** Every place Meta shows ads, so all of a campaign's tagged orders count toward it. */
const META_SOURCES = new Set(["Facebook", "Instagram", "Messenger", "Meta Audience Network"]);

/**
 * Puts our own paid orders next to each Meta campaign. An order belongs to a campaign when its link carried
 * utm_campaign = the campaign's name (Meta fills it in from {{campaign.name}}), cleaned the same way.
 */
export function matchCampaigns(meta: MetaCampaignRow[], ours: ReportRow[]): MatchedCampaign[] {
  const totals = new Map<string, { orders: number; sales: number }>();
  for (const r of ours) {
    if (!META_SOURCES.has(r.source)) continue;
    const t = totals.get(r.name) ?? { orders: 0, sales: 0 };
    t.orders += r.orders;
    t.sales += r.sales;
    totals.set(r.name, t);
  }
  return meta.map((c) => {
    const t = c.key ? totals.get(c.key) : undefined;
    return { ...c, ourOrders: t?.orders ?? 0, ourSales: t?.sales ?? 0 };
  });
}
