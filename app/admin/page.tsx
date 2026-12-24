import React from "react";
import Link from "next/link";
import { BranchStatusController } from "../../components/admin/BranchStatusController";
import { db } from "../../lib/db";
import { resolveReviewAction } from "../../actions/subscriptions";
import { getOverviewStats, listOrdersWithIssues } from "../../lib/order-service";
import { getAttentionCounts } from "../../lib/admin-orders-service";
import { listPaymentsNeedingReview } from "../../lib/subscription-lifecycle";
import { requirePageRole, ADMIN_ROLES } from "@/lib/page-guard";
import { hoursText } from "@/lib/branch-hours";
import { activePause } from "@/lib/branch-pause";

export const dynamic = "force-dynamic";

/** A number on the Overview. Tapping it opens the orders behind the number. */
function Stat({ label, value, hint, href }: { label: string; value: string | number; hint?: string; href: string }) {
  return (
    <Link
      href={href}
      className="group block rounded-2xl border border-neutral-800 bg-neutral-900/60 p-5 transition-colors hover:border-[#F29F05]/60 hover:bg-neutral-900 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F29F05]"
    >
      <p className="flex items-start justify-between gap-2 text-xs font-bold uppercase tracking-wider text-neutral-500">
        {label}
        <span aria-hidden="true" className="text-neutral-500 group-hover:text-[#F29F05]">→</span>
      </p>
      <p className="mt-2 text-3xl font-black text-white">{value}</p>
      {hint && <p className="mt-1 text-xs text-neutral-500">{hint}</p>}
    </Link>
  );
}

export default async function AdminDashboardPage() {
  await requirePageRole(ADMIN_ROLES, "/admin"); // must run before any data loads (see lib/page-guard.ts)
  const [stats, branches, issues, reviews, attention] = await Promise.all([
    getOverviewStats(),
    db.branch.findMany({ orderBy: { name: "asc" } }),
    listOrdersWithIssues(),
    listPaymentsNeedingReview().catch(() => []),
    getAttentionCounts(),
  ]);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-black text-white">Operations Overview</h1>
        <p className="mt-1 text-sm text-neutral-400">
          Today at a glance, branch availability, and anything that needs your attention.
        </p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Stat label="Orders today" value={stats.ordersToday} hint="Paid orders" href="/admin/orders?view=today" />
        <Stat
          label="Sales today"
          value={`₦${Number(stats.revenueToday).toLocaleString()}`}
          hint="Before delivery fee & tax"
          href="/admin/orders?view=today"
        />
        <Stat label="In progress" value={stats.activeOrders} hint="Confirmed → out for delivery" href="/admin/orders?view=active" />
        <Stat
          label="Ready for pickup / dispatch"
          value={stats.byStatus.READY ?? 0}
          hint={`${stats.byStatus.PREPARING ?? 0} preparing · ${stats.byStatus.OUT_FOR_DELIVERY ?? 0} on the road`}
          href="/admin/orders?view=active&status=READY"
        />
      </div>

      <div className="flex flex-wrap gap-3">
        <Link href="/kitchen" className="px-4 py-2 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-sm font-bold">
          Open Kitchen Queue →
        </Link>
        <Link href="/delivery" className="px-4 py-2 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-sm font-bold">
          Open Deliveries →
        </Link>
      </div>

      {(attention.runningLong > 0 || attention.needsRefund > 0) && (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-6 flex flex-wrap gap-6 items-center">
          {attention.runningLong > 0 && (
            <Link href="/admin/orders?attention=long" className="text-sm font-bold text-red-300 hover:underline">
              {attention.runningLong} order{attention.runningLong === 1 ? " is" : "s are"} running long →
            </Link>
          )}
          {attention.needsRefund > 0 && (
            <Link href="/admin/orders?attention=refund" className="text-sm font-bold text-[#CCC460] hover:underline">
              {attention.needsRefund} cancelled order{attention.needsRefund === 1 ? "" : "s"} still need a refund →
            </Link>
          )}
        </div>
      )}

      {issues.length > 0 && (
        <div className="rounded-2xl border border-red-500/30 bg-red-500/5 p-6">
          <h3 className="text-lg font-extrabold text-red-400 mb-3">
            Delivery issues needing attention ({issues.length})
          </h3>
          <ul className="space-y-3 text-sm">
            {issues.map((i) => (
              <li key={`${i.orderNumber}-${i.at}`} className="text-neutral-300">
                <span className="font-bold text-white">#{i.orderNumber}</span> — {i.note}
                <div className="text-xs text-neutral-500">
                  {i.address} {i.phone ? `· ${i.phone}` : ""} · {new Date(i.at).toLocaleTimeString()}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {reviews.length > 0 && (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-6">
          <h3 className="text-lg font-extrabold text-amber-400 mb-3">
            Meal-plan payments needing review ({reviews.length})
          </h3>
          <ul className="space-y-4 text-sm">
            {reviews.map((r) => (
              <li key={r.id} className="flex items-start justify-between gap-4 text-neutral-300">
                <div>
                  <span className="font-bold text-white">{r.customer}</span> · ₦{Number(r.amount).toLocaleString()}
                  <div className="text-xs text-neutral-500">
                    {r.note} Ref: {r.reference ?? "n/a"} · {r.email}
                  </div>
                </div>
                <form action={resolveReviewAction.bind(null, r.id)}>
                  <button type="submit" className="shrink-0 px-3 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-xs font-bold text-white">
                    Mark resolved
                  </button>
                </form>
              </li>
            ))}
          </ul>
        </div>
      )}

      <section className="space-y-4">
        <h2 className="text-xl font-extrabold text-white">Branches</h2>
        {branches.length === 0 && (
          <p className="text-sm text-neutral-500">No branches yet — run the seed script.</p>
        )}
        {branches.map((b) => (
          <BranchStatusController
            key={b.id}
            branchId={b.id}
            branchName={b.name}
            hoursText={hoursText(b)}
            isActive={b.isActive}
            pause={(() => {
              const p = activePause(b);
              return p ? { mode: p.mode, until: p.until?.toISOString() ?? null, note: p.note } : null;
            })()}
          />
        ))}
      </section>
    </div>
  );
}
