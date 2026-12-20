import React from "react";
import { KitchenLiveFeed } from "../../components/admin/KitchenLiveFeed";
import { listKitchenOrders } from "../../lib/order-service";
import { requirePageRole, KITCHEN_ROLES } from "@/lib/page-guard";
import { staffBranchId } from "@/lib/staff-branch";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function KitchenPage() {
  const user = await requirePageRole(KITCHEN_ROLES, "/kitchen"); // must run before any data loads (see lib/page-guard.ts)
  const branchId = await staffBranchId(user.id);
  const [initialOrders, branch] = await Promise.all([
    listKitchenOrders(branchId),
    branchId ? db.branch.findUnique({ where: { id: branchId }, select: { name: true } }) : null,
  ]);
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-black text-white">Kitchen Queue{branch ? `: ${branch.name}` : ""}</h1>
        <p className="mt-1 text-sm text-neutral-400">
          Paid orders appear here the moment payment clears. Move each one through Preparing and Ready.
        </p>
      </div>
      <KitchenLiveFeed initialOrders={initialOrders} />
    </div>
  );
}
