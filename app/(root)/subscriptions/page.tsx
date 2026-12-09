import type { Metadata } from "next";
import { auth } from "@/auth";
import { ComingSoon } from "@/components/meal-prep/ComingSoon";
import { MealPrepBuilder } from "@/components/meal-prep/MealPrepBuilder";
import { FEATURES, isFeatureEnabled } from "@/lib/features";
import { db } from "@/lib/db";
import Link from "next/link";
import { getPublicMealPlan } from "@/lib/meal-plan-service";

export const metadata: Metadata = {
  title: "Nigerian Meal Prep Plans in Lagos",
  description: "Weekly and monthly Nigerian meal prep plans in Lagos. Home-style jollof, fried rice, stews and proteins delivered on your schedule. Pause, skip or cancel any time.",
  alternates: { canonical: "/subscriptions" },
};

export const dynamic = "force-dynamic";

export default async function SubscriptionsPage({
  searchParams,
}: {
  searchParams: Promise<{ preview?: string }>;
}) {
  const live = await isFeatureEnabled(FEATURES.MEAL_PREP.key);
  const { preview } = await searchParams;
  const session = await auth();
  const canPreview = preview === "1" && session?.user?.role === "SYSTEM_ADMIN";

  if (!live && !canPreview) {
    return (
      <ComingSoon
        title="Weekly meal plans, sorted."
        blurb="Pick your meals, set your schedule, and we'll handle the cooking. Meal-prep plans are on the way. For now, you can order anything from the menu."
      />
    );
  }

  const plan = await getPublicMealPlan();
  const hasPlan = session?.user?.id
    ? (await db.subscription.count({ where: { userId: session.user.id, status: { in: ["ACTIVE", "PAUSED"] } } })) > 0
    : false;
  return (
    <>
      {!live && (
        <div className="text-center text-xs font-bold py-2" style={{ background: "#CCC460", color: "#2A0505" }}>
          Preview only: customers see &ldquo;Coming soon&rdquo; until you release this in Feature Releases.
        </div>
      )}
      {hasPlan && (
        <div className="text-center text-sm font-semibold py-3" style={{ background: "var(--brand-surface-high)", color: "var(--brand-on-surface)" }}>
          You already have a meal plan.{" "}
          <Link href="/subscriptions/manage" className="underline" style={{ color: "var(--brand-primary)" }}>Manage it</Link>
        </div>
      )}
      <MealPrepBuilder
        plan={plan}
        userEmail={session?.user?.email}
        paystackPublicKey={process.env.NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY || process.env.PAYSTACK_PUBLIC_KEY || ""}
      />
    </>
  );
}
