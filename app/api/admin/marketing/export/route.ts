import { NextRequest, NextResponse } from "next/server";
import { auth } from "../../../../../auth";
import { toCsv, type Cell } from "../../../../../lib/csv";
import { REPORT_DAYS, ordersExport, trafficReport } from "../../../../../lib/marketing-report";
import { metaAdsReport } from "../../../../../lib/meta-ads";
import { matchCampaigns } from "../../../../../lib/ads-match";

export const dynamic = "force-dynamic";

/** Marketing spreadsheets (ADMIN / SYSTEM_ADMIN): ?type=orders (one row per paid order) or ?type=summary. */
export async function GET(req: NextRequest) {
  const role = (await auth())?.user?.role;
  if (role !== "ADMIN" && role !== "SYSTEM_ADMIN") {
    return NextResponse.json({ error: "Only admins can export marketing data." }, { status: 403 });
  }
  const wanted = Number(req.nextUrl.searchParams.get("days"));
  const days = REPORT_DAYS.includes(wanted) ? wanted : 30;
  const type = req.nextUrl.searchParams.get("type") === "orders" ? "orders" : "summary";
  const stamp = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(new Date());

  let rows: Cell[][];
  if (type === "orders") {
    const orders = await ordersExport(days);
    rows = [
      ["Date (Lagos)", "Order", "Branch", "Type", "Area", "Source", "Medium", "Campaign", "Landing page", "Code", "Food (₦)", "Discount (₦)", "Food after discount (₦)", "Delivery fee (₦)", "Pack fee (₦)", "Customer", "Status"],
      ...orders.map((o) => [o.date, o.orderNumber, o.branch, o.type, o.area, o.source, o.medium, o.campaign, o.landingPage, o.code, o.food, o.discount, o.foodAfterDiscount, o.deliveryFee, o.packFee, o.customer, o.status]),
    ];
  } else {
    const [report, ads] = await Promise.all([trafficReport(days), metaAdsReport(days)]);
    rows = [
      [`Marketing summary, last ${days} days, exported ${stamp}`],
      [],
      ["By source", "Paid orders", "Food sales (₦)", "Average order (₦)", "Share of sales"],
      ...report.sources.map((r) => [r.name, r.orders, Math.round(r.sales), Math.round(r.sales / r.orders), report.sales ? `${Math.round((r.sales / report.sales) * 100)}%` : ""]),
      ["Total", report.orders, Math.round(report.sales)],
      [],
      ["By campaign", "Source", "Paid orders", "Food sales (₦)", "Average order (₦)"],
      ...report.campaigns.map((r) => [r.name, r.source, r.orders, Math.round(r.sales), Math.round(r.sales / r.orders)]),
    ];
    if (ads.status === "ok") {
      rows.push(
        [],
        ["Meta ads by campaign", "Spend", "Impressions", "Reach", "Link clicks", "Added to cart (Meta)", "Checkouts (Meta)", "Purchases (Meta)", "Purchase value (Meta)", "Our paid orders", "Our food sales (₦)", "Cost per order", "Sales per ₦1 spent"],
        ...matchCampaigns(ads.campaigns, report.campaigns).map((c) => [
          c.name, Math.round(c.spend), c.impressions, c.reach, c.clicks, c.addToCart, c.checkouts, c.purchases, Math.round(c.purchaseValue),
          c.ourOrders, Math.round(c.ourSales), c.ourOrders ? Math.round(c.spend / c.ourOrders) : "", c.spend ? (c.ourSales / c.spend).toFixed(2) : "",
        ]),
      );
    }
  }

  return new NextResponse(toCsv(rows), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="defoodies-${type}-${days}d-${stamp}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
