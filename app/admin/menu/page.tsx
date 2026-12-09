import React from "react";
import Link from "next/link";
import { BranchMenuTable } from "../../../components/admin/BranchMenuTable";
import { getBranchMenuTable, listBranches } from "../../../lib/menu-admin-service";
import { requirePageRole, ADMIN_ROLES } from "@/lib/page-guard";

export const dynamic = "force-dynamic";

export default async function MenuPricingPage({
  searchParams,
}: {
  searchParams: Promise<{ branch?: string }>;
}) {
  await requirePageRole(ADMIN_ROLES, "/admin/menu"); // must run before any data loads (see lib/page-guard.ts)
  const [branches, { branch: wanted }] = await Promise.all([listBranches(), searchParams]);

  if (branches.length === 0) {
    return <p className="text-sm text-neutral-500">No branches yet. Run the seed script first.</p>;
  }

  const current = branches.find((b) => b.id === wanted) ?? branches[0];
  const rows = await getBranchMenuTable(current.id);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-black text-white">Menu &amp; Pricing</h1>
        <p className="mt-1 text-sm text-neutral-400">
          What&apos;s on the menu at <strong className="text-white">{current.name}</strong> today. Changes show to customers immediately.
        </p>
      </div>

      {branches.length > 1 && (
        <nav className="flex flex-wrap gap-2" aria-label="Branch">
          {branches.map((b) => (
            <Link
              key={b.id}
              href={`/admin/menu?branch=${b.id}`}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold ${
                b.id === current.id ? "bg-[#F29F05] text-[#2A0505]" : "bg-neutral-800 text-neutral-300 hover:bg-neutral-700"
              }`}
            >
              {b.name}
              {!b.isActive && " (closed)"}
            </Link>
          ))}
        </nav>
      )}

      {/* key forces a fresh table (and fresh state) when switching branch */}
      <BranchMenuTable key={current.id} branchId={current.id} rows={rows} />
    </div>
  );
}
