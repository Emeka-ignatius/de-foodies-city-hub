import React from "react";
import { auth } from "../../../auth";
import { StaffAdmin } from "../../../components/admin/StaffAdmin";
import { listStaff } from "../../../lib/staff-service";

export const dynamic = "force-dynamic";

export default async function StaffPage() {
  const [session, staff] = await Promise.all([auth(), listStaff()]);
  const me = { id: session?.user?.id ?? "", role: session?.user?.role ?? "CUSTOMER" };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-black text-white">Team</h1>
        <p className="mt-1 text-sm text-neutral-400">
          Kitchen staff, delivery agents and admins. Switch someone off and they&apos;re locked out straight away.
        </p>
      </div>
      <StaffAdmin staff={staff} me={me} />
    </div>
  );
}
