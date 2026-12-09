import React from "react";
import { KitchenLiveFeed } from "../../components/admin/KitchenLiveFeed";
import { listKitchenOrders } from "../../lib/order-service";
import { requirePageRole, KITCHEN_ROLES } from "@/lib/page-guard";

export const dynamic = "force-dynamic";

export default async function KitchenPage() {
  await requirePageRole(KITCHEN_ROLES, "/kitchen"); // must run before any data loads (see lib/page-guard.ts)
  const initialOrders = await listKitchenOrders();
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-black text-white">Kitchen Queue</h1>
        <p className="mt-1 text-sm text-neutral-400">
          Paid orders appear here the moment payment clears. Move each one through Preparing and Ready.
        </p>
      </div>
      <KitchenLiveFeed initialOrders={initialOrders} />
    </div>
  );
}
