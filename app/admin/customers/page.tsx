import React from "react";
import Link from "next/link";
import { CopyNumbers } from "@/components/admin/CopyNumbers";
import { requirePageRole, ADMIN_ROLES } from "@/lib/page-guard";
import { listWinBackCustomers } from "@/lib/win-back-service";
import { SEGMENTS, SEGMENT_LABEL, filterSegment, parseSegment, segmentCounts } from "@/lib/win-back";
import { appUrl } from "@/lib/mail";
import { naira, waLink, winBackMessage } from "@/lib/whatsapp";

export const dynamic = "force-dynamic";

const when = (d: Date) => d.toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Lagos" });

export default async function AdminCustomersPage({ searchParams }: { searchParams: Promise<{ seg?: string }> }) {
  await requirePageRole(ADMIN_ROLES, "/admin/customers"); // must run before any data loads (see lib/page-guard.ts)
  const seg = parseSegment((await searchParams).seg);
  const all = await listWinBackCustomers();
  const counts = segmentCounts(all);
  const rows = filterSegment(all, seg);
  const site = appUrl();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-black text-white">Customers</h1>
        <p className="mt-1 text-sm text-neutral-400">Past customers to bring back. Tap &ldquo;Order again&rdquo; to open a ready-written WhatsApp message, then press Send. One customer at a time.</p>
        <p className="mt-2 inline-block rounded-lg border border-[#F29F05]/30 bg-[#F29F05]/10 px-3 py-1.5 text-xs font-bold text-[#F29F05]">Only customers who ticked the marketing box are listed.</p>
      </div>

      <div className="flex flex-wrap gap-3">
        {SEGMENTS.map((s) => (
          <Link
            key={s}
            href={s === "all" ? "/admin/customers" : `/admin/customers?seg=${s}`}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold ${seg === s ? "bg-[#F29F05] text-[#2A0505]" : "bg-neutral-800 text-neutral-300 hover:bg-neutral-700"}`}>
            {SEGMENT_LABEL[s]} ({counts[s]})
          </Link>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <CopyNumbers numbers={rows.filter((c) => c.phone).map((c) => `+${c.phone}`)} />
        <a href={`/api/admin/customers/export?seg=${seg}`} className="px-3 py-2 rounded-lg bg-neutral-800 text-neutral-200 text-xs font-bold hover:bg-neutral-700">
          Download CSV
        </a>
        <span className="text-xs text-neutral-500">{rows.length} customer{rows.length === 1 ? "" : "s"}</span>
      </div>

      <div className="rounded-2xl border border-neutral-800 bg-neutral-900/60 overflow-x-auto">
        {rows.length === 0 ? (
          <p className="p-6 text-sm text-neutral-400">No customers in this group yet.</p>
        ) : (
          <table className="w-full text-sm text-left">
            <thead className="text-xs uppercase text-neutral-500">
              <tr>
                <th className="p-3">Customer</th>
                <th className="p-3">Paid orders</th>
                <th className="p-3">Total spent</th>
                <th className="p-3">Last order</th>
                <th className="p-3">Favourite</th>
                <th className="p-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-800 text-neutral-200">
              {rows.map((c) => (
                <tr key={c.phone ?? c.email}>
                  <td className="p-3">
                    <div className="font-bold text-white">{c.name}</div>
                    <div className="text-xs text-neutral-500">{c.phone ? `+${c.phone}` : c.email}</div>
                  </td>
                  <td className="p-3">{c.paidOrders}</td>
                  <td className="p-3">{naira(c.totalSpent)}</td>
                  <td className="p-3">
                    {when(c.lastOrderAt)}
                    <div className="text-xs text-neutral-500">{c.daysSince} day{c.daysSince === 1 ? "" : "s"} ago</div>
                  </td>
                  <td className="p-3">{c.favouriteItem ?? "—"}</td>
                  <td className="p-3 text-right">
                    {c.phone ? (
                      <a
                        href={waLink(c.phone, winBackMessage({ name: c.name, lastDish: c.lastDish, siteUrl: site }))}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center px-3 py-2 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs font-extrabold hover:bg-emerald-500/20 whitespace-nowrap">
                        Order again
                      </a>
                    ) : (
                      <span className="text-xs text-neutral-600">No phone</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
