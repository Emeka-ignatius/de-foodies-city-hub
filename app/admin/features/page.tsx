import React from "react";
import Link from "next/link";
import { auth } from "../../../auth";
import { FeatureToggles } from "../../../components/admin/FeatureToggles";
import { listFeatureFlags } from "../../../lib/features";
import { requirePageRole, ADMIN_ROLES } from "@/lib/page-guard";

export const dynamic = "force-dynamic";

export default async function FeaturesPage() {
  await requirePageRole(ADMIN_ROLES, "/admin/features"); // must run before any data loads (see lib/page-guard.ts)
  const session = await auth();
  if (session?.user?.role !== "SYSTEM_ADMIN") {
    return (
      <div className="max-w-lg">
        <h1 className="text-2xl font-black text-white">System admins only</h1>
        <p className="mt-2 text-sm text-neutral-400">
          Releasing features to the public is restricted to system admins.{" "}
          <Link href="/admin" className="text-[#F29F05] underline">
            Back to overview
          </Link>
        </p>
      </div>
    );
  }

  const flags = await listFeatureFlags();
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-black text-white">Feature Releases</h1>
        <p className="mt-1 text-sm text-neutral-400">
          Features stay hidden behind a &ldquo;Coming soon&rdquo; page until you release them. Admins can prepare content in the meantime.
        </p>
      </div>
      <FeatureToggles flags={flags} />
    </div>
  );
}
