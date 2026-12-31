import React from "react";
import Link from "next/link";
import { AdminOrdersList } from "../../../components/admin/AdminOrdersList";
import { FULFILLMENT_TYPES, ORDER_STATUSES, getAttentionCounts, listAdminOrders, listDeliveryAgents } from "../../../lib/admin-orders-service";
import { requirePageRole, ADMIN_ROLES } from "@/lib/page-guard";
import { staffBranchId } from "@/lib/staff-branch";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

type Params = { status?: string; type?: string; q?: string; attention?: string; unpaid?: string; view?: string; page?: string; branch?: string };

const STATUS_LABEL: Record<string, string> = {
  AWAITING_PAYMENT: "Awaiting payment",
  CONFIRMED: "Confirmed",
  PREPARING: "Preparing",
  READY: "Ready",
  OUT_FOR_DELIVERY: "Out for delivery",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
};
const VIEW_LABEL = { today: "Today's paid orders", active: "In progress" } as const;
const TYPE_LABEL: Record<string, string> = { DELIVERY: "Delivery", PICKUP: "Pickup", DINE_IN: "Dine-in" };
const field = "h-10 px-3 rounded-lg bg-neutral-950 border border-neutral-700 text-white text-sm focus:outline-none focus:border-[#F29F05]";

export default async function AdminOrdersPage({ searchParams }: { searchParams: Promise<Params> }) {
  const user = await requirePageRole(ADMIN_ROLES, "/admin/orders"); // must run before any data loads (see lib/page-guard.ts)
  const p = await searchParams;
  const attention = p.attention === "long" || p.attention === "refund" ? p.attention : undefined;
  const unpaid = p.unpaid === "1";
  const view = p.view === "today" || p.view === "active" ? p.view : undefined;
  // An admin tied to a branch sees that branch only; everyone else can pick one.
  const [myBranch, branches] = await Promise.all([staffBranchId(user.id), db.branch.findMany({ orderBy: { createdAt: "asc" }, select: { id: true, name: true } })]);
  const branch = myBranch ?? (branches.some((b) => b.id === p.branch) ? p.branch : undefined);
  const [{ rows, total, page, pages }, counts, agents] = await Promise.all([
    listAdminOrders({ status: p.status, type: p.type, q: p.q, attention, unpaid, view, branch, page: Number(p.page) || 1 }),
    getAttentionCounts(new Date(), branch),
    listDeliveryAgents(),
  ]);

  const link = (over: Partial<Params>) => {
    const next = { ...p, ...over };
    const qs = new URLSearchParams(Object.entries(next).filter(([, v]) => v) as [string, string][]).toString();
    return `/admin/orders${qs ? `?${qs}` : ""}`;
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-black text-white">Orders</h1>
        <p className="mt-1 text-sm text-neutral-400">Every order, newest first. Open one to see the details, move it along, or cancel and refund it.</p>
      </div>

      <div className="flex flex-wrap gap-3">
        {view && (
          <Link href="/admin/orders" className="px-3 py-1.5 rounded-lg text-xs font-bold bg-[#F29F05] text-[#2A0505]" aria-label={`Stop showing ${VIEW_LABEL[view]} and show all orders`}>
            {VIEW_LABEL[view]} ✕
          </Link>
        )}
        <Link href={link({ attention: attention === "long" ? undefined : "long", view: undefined, page: undefined })} className={`px-3 py-1.5 rounded-lg text-xs font-bold ${attention === "long" ? "bg-red-500/30 text-red-200" : "bg-neutral-800 text-neutral-300 hover:bg-neutral-700"}`}>
          Running long ({counts.runningLong})
        </Link>
        <Link href={link({ attention: attention === "refund" ? undefined : "refund", view: undefined, page: undefined })} className={`px-3 py-1.5 rounded-lg text-xs font-bold ${attention === "refund" ? "bg-[#CCC460]/30 text-[#CCC460]" : "bg-neutral-800 text-neutral-300 hover:bg-neutral-700"}`}>
          Needs refund ({counts.needsRefund})
        </Link>
        <Link href={link({ unpaid: unpaid ? undefined : "1", status: undefined, view: undefined, attention: undefined, page: undefined })} className={`px-3 py-1.5 rounded-lg text-xs font-bold ${unpaid ? "bg-sky-500/30 text-sky-200" : "bg-neutral-800 text-neutral-300 hover:bg-neutral-700"}`}>
          Unpaid
        </Link>
      </div>

      <form method="get" className="flex flex-wrap items-end gap-3">
        <input name="q" defaultValue={p.q ?? ""} placeholder="Search order #, name, phone, email" aria-label="Search orders" className={`${field} w-72`} />
        <select name="status" defaultValue={p.status ?? ""} aria-label="Status" className={field}>
          <option value="">All statuses</option>
          {ORDER_STATUSES.map((s) => (
            <option key={s} value={s}>
              {STATUS_LABEL[s]}
            </option>
          ))}
        </select>
        <select name="type" defaultValue={p.type ?? ""} aria-label="Type" className={field}>
          <option value="">All types</option>
          {FULFILLMENT_TYPES.map((t) => (
            <option key={t} value={t}>
              {TYPE_LABEL[t]}
            </option>
          ))}
        </select>
        {branches.length > 1 && !myBranch && (
          <select name="branch" defaultValue={branch ?? ""} aria-label="Branch" className={field}>
            <option value="">All branches</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        )}
        <button type="submit" className="h-10 px-4 rounded-lg bg-[#F29F05] text-[#2A0505] text-xs font-extrabold hover:bg-[#D98C00]">
          Filter
        </button>
        {(p.q || p.status || p.type || p.branch || attention || unpaid || view) && (
          <Link href="/admin/orders" className="text-xs font-bold text-neutral-400 hover:underline pb-3">
            Clear
          </Link>
        )}
      </form>

      <div className="rounded-2xl border border-neutral-800 bg-neutral-900/60 p-6">
        <p className="text-xs text-neutral-500 mb-2">{total} order{total === 1 ? "" : "s"}</p>
        <AdminOrdersList rows={rows} agents={agents} />
        {pages > 1 && (
          <div className="mt-4 flex items-center justify-between text-xs">
            {page > 1 ? <Link href={link({ page: String(page - 1) })} className="font-bold text-[#F29F05] hover:underline">← Newer</Link> : <span />}
            <span className="text-neutral-500">Page {page} of {pages}</span>
            {page < pages ? <Link href={link({ page: String(page + 1) })} className="font-bold text-[#F29F05] hover:underline">Older →</Link> : <span />}
          </div>
        )}
      </div>
    </div>
  );
}
