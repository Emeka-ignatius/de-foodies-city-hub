import React from "react";
import Link from "next/link";
import { LinkBuilder } from "@/components/admin/LinkBuilder";
import { requirePageRole, ADMIN_ROLES } from "@/lib/page-guard";
import { REPORT_DAYS, trafficReport, type ReportRow } from "@/lib/marketing-report";
import { listPromos } from "@/lib/promo-service";
import { appUrl } from "@/lib/mail";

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

export default async function MarketingPage({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  await requirePageRole(ADMIN_ROLES, "/admin/marketing"); // must run before any data loads (see lib/page-guard.ts)
  const wanted = Number((await searchParams).days);
  const days = REPORT_DAYS.includes(wanted) ? wanted : 30;
  const [report, promos] = await Promise.all([trafficReport(days), listPromos()]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-black text-white">Where orders come from</h1>
          <p className="mt-1 text-sm text-neutral-400">
            {report.orders} paid order{report.orders === 1 ? "" : "s"}, {naira(report.sales)} of food, in the last {days} days.
          </p>
        </div>
        <nav className="flex gap-2" aria-label="Period">
          {REPORT_DAYS.map((d) => (
            <Link key={d} href={`/admin/marketing?days=${d}`} aria-current={d === days ? "true" : undefined} className={`rounded-lg px-3 py-1.5 text-xs font-bold ${d === days ? "bg-neutral-200 text-neutral-900" : "bg-neutral-800 text-neutral-300 hover:bg-neutral-700"}`}>
              {d} days
            </Link>
          ))}
        </nav>
      </div>

      {report.sources.length === 0 ? (
        <p className="rounded-2xl border border-neutral-800 bg-neutral-900/60 p-6 text-sm text-neutral-400">No paid orders in this period yet.</p>
      ) : (
        <Report title="By source" first="Source" rows={report.sources} total={report.sales} />
      )}
      {report.campaigns.length > 0 && <Report title="By campaign" first="Campaign" rows={report.campaigns} total={report.sales} showSource />}

      <LinkBuilder site={appUrl()} codes={promos.filter((p) => p.state === "live").map((p) => p.code)} />

      <p className="max-w-2xl text-xs leading-relaxed text-neutral-500">
        A customer counts under the last place we know they came from in the 30 days before ordering. &ldquo;Direct / unknown&rdquo; is people who typed your address or opened a link without tags, which
        includes most links shared in WhatsApp. Sales are food after discounts, without packs, delivery or VAT. Visitor numbers are in Vercel, under Analytics.
      </p>
    </div>
  );
}
