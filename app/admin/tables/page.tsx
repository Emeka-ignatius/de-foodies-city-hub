import React from "react";
import Link from "next/link";
import { TablesAdmin } from "../../../components/admin/TablesAdmin";
import { listBranches } from "../../../lib/menu-admin-service";
import { getTablesForAdmin } from "../../../lib/tables-service";
import { requirePageRole, ADMIN_ROLES } from "@/lib/page-guard";

export const dynamic = "force-dynamic";

export default async function TablesPage({ searchParams }: { searchParams: Promise<{ branch?: string }> }) {
  await requirePageRole(ADMIN_ROLES, "/admin/tables"); // must run before any data loads (see lib/page-guard.ts)
  const [branches, { branch: wanted }] = await Promise.all([listBranches(), searchParams]);

  if (branches.length === 0) {
    return <p className="text-sm text-neutral-500">No branches yet. Run the seed script first.</p>;
  }

  const current = branches.find((b) => b.id === wanted) ?? branches[0];
  const tables = await getTablesForAdmin(current.id);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-black text-white">Dine-in Tables</h1>
        <p className="mt-1 text-sm text-neutral-400">
          The tables at <strong className="text-white">{current.name}</strong>. Dine-in customers pick from this list, so they can never choose a table that doesn&apos;t exist.
        </p>
      </div>

      {branches.length > 1 && (
        <nav className="flex flex-wrap gap-2" aria-label="Branch">
          {branches.map((b) => (
            <Link
              key={b.id}
              href={`/admin/tables?branch=${b.id}`}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold ${
                b.id === current.id ? "bg-[#F29F05] text-[#2A0505]" : "bg-neutral-800 text-neutral-300 hover:bg-neutral-700"
              }`}
            >
              {b.name}
            </Link>
          ))}
        </nav>
      )}

      <TablesAdmin key={current.id} branchId={current.id} tables={tables} />
    </div>
  );
}
