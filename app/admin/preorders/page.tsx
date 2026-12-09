import React from "react";
import { PreordersAdmin } from "../../../components/admin/PreordersAdmin";
import { getPreorderDashboard } from "../../../lib/preorder-service";
import { getPreorderConfig } from "../../../lib/preorder-config";
import { requirePageRole, ADMIN_ROLES } from "@/lib/page-guard";

export const dynamic = "force-dynamic";

export default async function AdminPreordersPage() {
  await requirePageRole(ADMIN_ROLES, "/admin/preorders"); // must run before any data loads (see lib/page-guard.ts)
  const data = await getPreorderDashboard();
  const { openingNote } = getPreorderConfig();
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-black text-white">Pre-orders</h1>
        <p className="mt-1 text-sm text-neutral-400">
          Orders taken from the coming-soon page. Paid ones are held here, out of the kitchen&apos;s way, until you send them on opening day.
        </p>
      </div>
      <PreordersAdmin {...data} openingNote={openingNote} />
    </div>
  );
}
