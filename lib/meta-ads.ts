import { cleanLabel } from "./attribution";
import { startOfBusinessDay } from "./branch-availability";

/**
 * Facebook/Instagram ad results per campaign, read from Meta's Ads Insights API, so the Marketing page can show what
 * each campaign cost next to the orders it brought in. Off until META_ADS_ACCESS_TOKEN and META_AD_ACCOUNT_ID are set.
 *
 * Meta's "purchases" are what the pixel saw; our own order records are the real sales. Both are shown, and ads are
 * judged on ours: orders tagged with the campaign's name (utm_campaign={{campaign.name}} in the ad's URL parameters).
 */

export interface MetaCampaignRow {
  name: string;
  /** The campaign name as it appears in a tagged link, used to find our orders from it */
  key: string;
  spend: number;
  impressions: number;
  reach: number;
  clicks: number;
  addToCart: number;
  checkouts: number;
  purchases: number;
  purchaseValue: number;
}

export type MetaAdsReport =
  | { status: "off" }
  | { status: "error"; message: string }
  | { status: "ok"; currency: string; campaigns: MetaCampaignRow[] };

interface InsightAction {
  action_type: string;
  value: string;
}

interface InsightRow {
  campaign_name?: string;
  spend?: string;
  impressions?: string;
  reach?: string;
  inline_link_clicks?: string;
  clicks?: string;
  actions?: InsightAction[];
  action_values?: InsightAction[];
  account_currency?: string;
}

/** Meta reports the same event under several names depending on where it was counted; take the first it gives. */
const PURCHASE = ["offsite_conversion.fb_pixel_purchase", "purchase", "omni_purchase"];
const ADD_TO_CART = ["offsite_conversion.fb_pixel_add_to_cart", "add_to_cart", "omni_add_to_cart"];
const CHECKOUT = ["offsite_conversion.fb_pixel_initiate_checkout", "initiate_checkout", "omni_initiated_checkout"];

function pick(list: InsightAction[] | undefined, types: string[]): number {
  for (const t of types) {
    const hit = list?.find((a) => a.action_type === t);
    if (hit) return Number(hit.value) || 0;
  }
  return 0;
}

const num = (v: string | undefined) => Number(v ?? 0) || 0;

/** The Lagos calendar dates Meta expects, matching the days the rest of the Marketing page counts. */
export function lagosRange(days: number, now = new Date()) {
  const start = new Date(startOfBusinessDay(now).getTime() - (days - 1) * 24 * 60 * 60 * 1000);
  const fmt = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(d);
  return { since: fmt(start), until: fmt(now) };
}

export function parseInsights(rows: InsightRow[]): { currency: string; campaigns: MetaCampaignRow[] } {
  const campaigns = rows.map((r) => {
    const name = r.campaign_name ?? "Unnamed campaign";
    return {
      name,
      key: cleanLabel(name) ?? "",
      spend: num(r.spend),
      impressions: num(r.impressions),
      reach: num(r.reach),
      clicks: num(r.inline_link_clicks ?? r.clicks),
      addToCart: pick(r.actions, ADD_TO_CART),
      checkouts: pick(r.actions, CHECKOUT),
      purchases: pick(r.actions, PURCHASE),
      purchaseValue: pick(r.action_values, PURCHASE),
    };
  });
  return { currency: rows[0]?.account_currency ?? "NGN", campaigns: campaigns.sort((a, b) => b.spend - a.spend) };
}

export async function metaAdsReport(days: number, now = new Date()): Promise<MetaAdsReport> {
  const token = process.env.META_ADS_ACCESS_TOKEN?.trim();
  const account = (process.env.META_AD_ACCOUNT_ID ?? "").replace(/\D/g, "");
  if (!token || !account) return { status: "off" };

  const version = (process.env.META_GRAPH_VERSION ?? "v25.0").replace(/[^v0-9.]/g, "");
  const url = new URL(`https://graph.facebook.com/${version}/act_${account}/insights`);
  url.searchParams.set("level", "campaign");
  url.searchParams.set("fields", "campaign_name,spend,impressions,reach,inline_link_clicks,actions,action_values,account_currency");
  url.searchParams.set("time_range", JSON.stringify(lagosRange(days, now)));
  url.searchParams.set("limit", "100");

  try {
    const res = await fetch(url, {
      // The token goes in a header, not the URL, so it never shows up in logs.
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    const json = (await res.json().catch(() => null)) as { data?: InsightRow[]; error?: { message?: string } } | null;
    if (!res.ok || !json?.data) {
      const message = json?.error?.message ?? `Meta answered ${res.status}`;
      console.error("[meta-ads] insights failed:", message);
      return { status: "error", message };
    }
    return { status: "ok", ...parseInsights(json.data) };
  } catch (err) {
    console.error("[meta-ads] insights failed:", err);
    return { status: "error", message: "Couldn't reach Meta. Try again in a minute." };
  }
}
