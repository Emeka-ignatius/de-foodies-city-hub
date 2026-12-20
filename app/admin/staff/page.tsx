import React from "react";
import { auth } from "../../../auth";
import { StaffAdmin } from "../../../components/admin/StaffAdmin";
import { listStaff } from "../../../lib/staff-service";
import { requirePageRole, ADMIN_ROLES } from "@/lib/page-guard";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function StaffPage() {
  await requirePageRole(ADMIN_ROLES, "/admin/staff"); // must run before any data loads (see lib/page-guard.ts)
  const [session, staff, branches] = await Promise.all([auth(), listStaff(), db.branch.findMany({ orderBy: { createdAt: "asc" }, select: { id: true, name: true } })]);
  const me = { id: session?.user?.id ?? "", role: session?.user?.role ?? "CUSTOMER" };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-black text-white">Team</h1>
        <p className="mt-1 text-sm text-neutral-400">
          Kitchen staff, delivery agents and admins. Switch someone off and they&apos;re locked out straight away.
        </p>
      </div>
      <StaffAdmin staff={staff} me={me} branches={branches} />
    </div>
  );
}
