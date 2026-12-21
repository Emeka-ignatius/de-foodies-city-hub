import React from "react";
import { BranchesAdmin } from "../../../components/admin/BranchesAdmin";
import { listBranchesAdmin } from "../../../lib/branch-admin-service";
import { requirePageRole, ADMIN_ROLES } from "@/lib/page-guard";

export const dynamic = "force-dynamic";

export default async function BranchesPage() {
  await requirePageRole(ADMIN_ROLES, "/admin/branches"); // must run before any data loads (see lib/page-guard.ts)
  const branches = await listBranchesAdmin();
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-black text-white">Branches</h1>
        <p className="mt-1 max-w-3xl text-sm text-neutral-400">
          Each kitchen, where it is and when it cooks. Customers never pick a branch for delivery: their order goes to the nearest open kitchen that has every
          dish in their cart. If a nearer kitchen is closed, they can choose to have it cooked there when it opens. For pickup they see every branch.
        </p>
      </div>
      <BranchesAdmin branches={branches} />
    </div>
  );
}
