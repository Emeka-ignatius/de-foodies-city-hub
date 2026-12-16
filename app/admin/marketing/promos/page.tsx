import React from "react";
import { PromosAdmin } from "@/components/admin/PromosAdmin";
import { requirePageRole, ADMIN_ROLES } from "@/lib/page-guard";
import { listPromos } from "@/lib/promo-service";

export const dynamic = "force-dynamic";

export default async function PromosPage() {
  await requirePageRole(ADMIN_ROLES, "/admin/marketing/promos"); // must run before any data loads (see lib/page-guard.ts)
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-black text-white">Promo codes</h1>
        <p className="mt-1 text-sm text-neutral-400">Customers type these at checkout. The discount comes off the food only; packs and delivery are still paid in full.</p>
      </div>
      <PromosAdmin promos={await listPromos()} />
    </div>
  );
}
