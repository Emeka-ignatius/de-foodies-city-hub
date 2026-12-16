import React from "react";
import { ReferralsAdmin } from "@/components/admin/ReferralsAdmin";
import { requirePageRole, ADMIN_ROLES } from "@/lib/page-guard";
import { getReferralSettings, referralReport } from "@/lib/referral-service";

export const dynamic = "force-dynamic";

export default async function ReferralsPage() {
  await requirePageRole(ADMIN_ROLES, "/admin/marketing/referrals"); // must run before any data loads (see lib/page-guard.ts)
  const [settings, report] = await Promise.all([getReferralSettings(), referralReport()]);
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-black text-white">Referrals</h1>
        <p className="mt-1 text-sm text-neutral-400">Customers who have ordered get their own code to share. A friend&apos;s first order is cheaper, and the customer earns money off their next one.</p>
      </div>
      <ReferralsAdmin settings={settings} report={report} />
    </div>
  );
}
