import React from "react";
import Link from "next/link";
import { LinkBuilder } from "@/components/admin/LinkBuilder";
import { requirePageRole, ADMIN_ROLES } from "@/lib/page-guard";
import { REPORT_DAYS, trafficReport, type ReportRow } from "@/lib/marketing-report";
import { listPromos } from "@/lib/promo-service";
import { appUrl } from "@/lib/mail";
import { metaAdsReport, type MetaAdsReport } from "@/lib/meta-ads";
import { matchCampaigns } from "@/lib/ads-match";

export const dynamic = "force-dynamic";

const naira = (n: number) => `₦${Math.round(n).toLocaleString("en-NG")}`;
const th = "py-2 pr-4 font-bold";
const td = "py-3 pr-4 tabular-nums";

function Report({ title, rows, total, first, showSource }: { title: string; rows: ReportRow[]; total: number; first: string; showSource?: boolean }) {
  return (
    <section className="rounded-2xl border border-neutral-800 bg-neutral-900/60 p-6">
      <h2 className="mb-3 text-lg font-extrabold text-white">{title}</h2>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[480px] text-left text-sm">
          <thead className="text-xs text-neutral-500">
            <tr>
              <th className={th}>{first}</th>
              {showSource && <th className={th}>Source</th>}
              <th className={`${th} text-right`}>Paid orders</th>
              <th className={`${th} text-right`}>Food sales</th>
              <th className={`${th} text-right`}>Average order</th>
              <th className="py-2 text-right font-bold">Share of sales</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-800 text-neutral-300">
            {rows.map((r) => (
              <tr key={`${r.source}|${r.name}`}>
                <td className="py-3 pr-4 font-bold text-white">{r.name}</td>
                {showSource && <td className="py-3 pr-4">{r.source}</td>}
                <td className={`${td} text-right`}>{r.orders}</td>
                <td className={`${td} text-right`}>{naira(r.sales)}</td>
                <td className={`${td} text-right`}>{naira(r.sales / r.orders)}</td>
                <td className="py-3 text-right tabular-nums">{total > 0 ? `${Math.round((r.sales / total) * 100)}%` : "–"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

const count = (n: number) => Math.round(n).toLocaleString("en-NG");

/** Facebook/Instagram campaigns: what Meta says they did, next to the paid orders our own records tie to them. */
function MetaAds({ ads, ours }: { ads: MetaAdsReport; ours: ReportRow[] }) {
  if (ads.status === "off") {
    return (
      <section className="rounded-2xl border border-neutral-800 bg-neutral-900/60 p-6 text-sm text-neutral-400">
        <h2 className="mb-2 text-lg font-extrabold text-white">Facebook &amp; Instagram ads</h2>
        <p className="max-w-2xl leading-relaxed">
          Ad spend and results show here once <code className="text-neutral-300">META_ADS_ACCESS_TOKEN</code> and{" "}
          <code className="text-neutral-300">META_AD_ACCOUNT_ID</code> are set (see docs/LAUNCH.md). Until then, ad orders still appear above under
          Facebook or Instagram when the ads use tagged links.
        </p>
      </section>
    );
  }
  if (ads.status === "error") {
    return (
      <section className="rounded-2xl border border-red-900/60 bg-red-950/30 p-6 text-sm text-red-200">
        <h2 className="mb-2 text-lg font-extrabold text-white">Facebook &amp; Instagram ads</h2>
        <p>Couldn&rsquo;t load ad results from Meta: {ads.message}</p>
      </section>
    );
  }

  const rows = matchCampaigns(ads.campaigns, ours);
  const sum = (f: (r: (typeof rows)[number]) => number) => rows.reduce((n, r) => n + f(r), 0);
  const spend = sum((r) => r.spend);
  const orders = sum((r) => r.ourOrders);
  const sales = sum((r) => r.ourSales);
  const money = (n: number) => (ads.currency === "NGN" ? naira(n) : `${ads.currency} ${count(n)}`);

  return (
    <section className="rounded-2xl border border-neutral-800 bg-neutral-900/60 p-6">
      <h2 className="text-lg font-extrabold text-white">Facebook &amp; Instagram ads</h2>
      {rows.length === 0 ? (
        <p className="mt-2 text-sm text-neutral-400">No ads ran in this period.</p>
      ) : (
        <>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              ["Spent", money(spend)],
              ["Paid orders from ads", count(orders)],
              ["Cost per order", orders ? money(spend / orders) : "–"],
              ["Sales per ₦1 spent", spend ? `₦${(sales / spend).toFixed(2)}` : "–"],
            ].map(([label, value]) => (
              <div key={label} className="rounded-xl bg-neutral-800/60 p-4">
                <p className="text-xs text-neutral-500">{label}</p>
                <p className="mt-1 text-xl font-black tabular-nums text-white">{value}</p>
              </div>
            ))}
          </div>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[860px] text-left text-sm">
              <thead className="text-xs text-neutral-500">
                <tr>
                  <th className={th}>Campaign</th>
                  <th className={`${th} text-right`}>Spent</th>
                  <th className={`${th} text-right`}>Reach</th>
                  <th className={`${th} text-right`}>Link clicks</th>
                  <th className={`${th} text-right`}>Add to cart</th>
                  <th className={`${th} text-right`}>Checkouts</th>
                  <th className={`${th} text-right`}>Meta purchases</th>
                  <th className={`${th} text-right`}>Our paid orders</th>
                  <th className={`${th} text-right`}>Our food sales</th>
                  <th className="py-2 text-right font-bold">Cost per order</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-800 text-neutral-300">
                {rows.map((r) => (
                  <tr key={r.name}>
                    <td className="py-3 pr-4 font-bold text-white">{r.name}</td>
                    <td className={`${td} text-right`}>{money(r.spend)}</td>
                    <td className={`${td} text-right`}>{count(r.reach)}</td>
                    <td className={`${td} text-right`}>{count(r.clicks)}</td>
                    <td className={`${td} text-right`}>{count(r.addToCart)}</td>
                    <td className={`${td} text-right`}>{count(r.checkouts)}</td>
                    <td className={`${td} text-right`}>{count(r.purchases)}</td>
                    <td className={`${td} text-right`}>{count(r.ourOrders)}</td>
                    <td className={`${td} text-right`}>{naira(r.ourSales)}</td>
                    <td className="py-3 text-right tabular-nums">{r.ourOrders ? money(r.spend / r.ourOrders) : "–"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      <p className="mt-4 max-w-3xl text-xs leading-relaxed text-neutral-500">
        &ldquo;Our paid orders&rdquo; are real orders whose link carried the campaign&rsquo;s name. For that, set each ad&rsquo;s URL parameters in Ads Manager to{" "}
        <code className="text-neutral-400">utm_source={"{{site_source_name}}"}&amp;utm_medium=cpc&amp;utm_campaign={"{{campaign.name}}"}</code>. Meta&rsquo;s own counts include people who
        saw an ad and ordered days later, so they can differ from ours.
      </p>
    </section>
  );
}

export default async function MarketingPage({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  await requirePageRole(ADMIN_ROLES, "/admin/marketing"); // must run before any data loads (see lib/page-guard.ts)
  const wanted = Number((await searchParams).days);
  const days = REPORT_DAYS.includes(wanted) ? wanted : 30;
  const [report, promos, ads] = await Promise.all([trafficReport(days), listPromos(), metaAdsReport(days)]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-black text-white">Where orders come from</h1>
          <p className="mt-1 text-sm text-neutral-400">
            {report.orders} paid order{report.orders === 1 ? "" : "s"}, {naira(report.sales)} of food, in the last {days} days.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
        <nav className="flex gap-2" aria-label="Period">
          {REPORT_DAYS.map((d) => (
            <Link key={d} href={`/admin/marketing?days=${d}`} aria-current={d === days ? "true" : undefined} className={`rounded-lg px-3 py-1.5 text-xs font-bold ${d === days ? "bg-neutral-200 text-neutral-900" : "bg-neutral-800 text-neutral-300 hover:bg-neutral-700"}`}>
              {d} days
            </Link>
          ))}
        </nav>
          {/* Plain links: the browser downloads the file, and the admin check runs on the server */}
          <a href={`/api/admin/marketing/export?type=summary&days=${days}`} className="rounded-lg bg-[#F29F05] px-3 py-1.5 text-xs font-bold text-[#2A0505] hover:brightness-110">
            Download summary (CSV)
          </a>
          <a href={`/api/admin/marketing/export?type=orders&days=${days}`} className="rounded-lg bg-neutral-800 px-3 py-1.5 text-xs font-bold text-neutral-200 hover:bg-neutral-700">
            Download orders (CSV)
          </a>
        </div>
      </div>

      {report.sources.length === 0 ? (
        <p className="rounded-2xl border border-neutral-800 bg-neutral-900/60 p-6 text-sm text-neutral-400">No paid orders in this period yet.</p>
      ) : (
        <Report title="By source" first="Source" rows={report.sources} total={report.sales} />
      )}
      {report.campaigns.length > 0 && <Report title="By campaign" first="Campaign" rows={report.campaigns} total={report.sales} showSource />}

      <MetaAds ads={ads} ours={report.campaigns} />

      <LinkBuilder site={appUrl()} codes={promos.filter((p) => p.state === "live").map((p) => p.code)} />

      <p className="max-w-2xl text-xs leading-relaxed text-neutral-500">
        A customer counts under the last place we know they came from in the 30 days before ordering. &ldquo;Direct / unknown&rdquo; is people who typed your address or opened a link without tags, which
        includes most links shared in WhatsApp. Sales are food after discounts, without packs, delivery or VAT. Visitor numbers are in Vercel, under Analytics.
      </p>
    </div>
  );
}
