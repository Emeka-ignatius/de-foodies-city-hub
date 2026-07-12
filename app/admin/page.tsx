import React from "react";
import { BranchStatusController } from "../../components/admin/BranchStatusController";
import { KitchenLiveFeed } from "../../components/admin/KitchenLiveFeed";

export const dynamic = "force-dynamic";

export default async function AdminDashboardPage() {
  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-black text-white">Operational Command Center</h1>
        <p className="mt-1 text-sm text-neutral-400">
          Manage location ordering status, track live incoming orders, and coordinate kitchen fulfillment.
        </p>
      </div>

      {/* Admin control bar: Open / Close Branch */}
      <BranchStatusController
        initialIsActive={true}
        branchName="De-Foodies City Hub — Downtown"
      />

      {/* Real-Time Kitchen SSE stream feed */}
      <KitchenLiveFeed />
    </div>
  );
}
