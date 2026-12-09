import React from "react";
import { auth } from "../../../auth";
import { MealPlanAdmin } from "../../../components/admin/MealPlanAdmin";
import { RunBillingButton } from "../../../components/admin/RunBillingButton";
import { isFeatureEnabled, FEATURES } from "../../../lib/features";
import { getAdminMealPlan } from "../../../lib/meal-plan-service";
import { requirePageRole, ADMIN_ROLES } from "@/lib/page-guard";

export const dynamic = "force-dynamic";

export default async function MealPrepAdminPage() {
  await requirePageRole(ADMIN_ROLES, "/admin/meal-prep"); // must run before any data loads (see lib/page-guard.ts)
  const [data, live, session] = await Promise.all([
    getAdminMealPlan(),
    isFeatureEnabled(FEATURES.MEAL_PREP.key),
    auth(),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-black text-white">Meal-Prep Plans</h1>
        <p className="mt-1 text-sm text-neutral-400">
          Everything customers see in the plan builder is set here. Nothing appears until you publish it.
        </p>
        <p className="mt-3 inline-flex items-center gap-2 text-xs font-bold px-3 py-1.5 rounded-full border border-neutral-700 text-neutral-300">
          <span className={`h-2 w-2 rounded-full ${live ? "bg-emerald-400" : "bg-[#CCC460]"}`} />
          {live ? "Feature is live to customers" : "Feature is not released yet. Customers see Coming Soon"}
          {session?.user?.role !== "SYSTEM_ADMIN" && !live && (
            <span className="text-neutral-500 font-normal">(a system admin releases it)</span>
          )}
        </p>
      </div>
      {session?.user?.role === "SYSTEM_ADMIN" && <RunBillingButton />}
      <MealPlanAdmin {...data} frequencies={data.frequencies as React.ComponentProps<typeof MealPlanAdmin>["frequencies"]} />
    </div>
  );
}
