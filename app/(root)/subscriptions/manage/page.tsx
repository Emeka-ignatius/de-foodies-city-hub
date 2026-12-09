import { NO_INDEX } from "@/lib/seo";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { ManageSubscription } from "@/components/meal-prep/ManageSubscription";
import { getManageView } from "@/lib/subscription-lifecycle";

export const metadata: Metadata = { title: "Your Meal Plan", robots: NO_INDEX };
export const dynamic = "force-dynamic";

export default async function ManageSubscriptionPage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/login?callbackUrl=/subscriptions/manage");

  // Deliberately not behind the feature flag: existing subscribers must always be able to pause or cancel.
  const view = await getManageView(session.user.id);
  if (!view) {
    return (
      <div className="max-w-md mx-auto py-20 text-center px-4">
        <h1 className="font-heading font-bold text-2xl mb-2" style={{ color: "var(--brand-on-surface)" }}>No active meal plan</h1>
        <p className="text-sm mb-6" style={{ color: "var(--brand-secondary-text)" }}>You don't have a meal plan yet.</p>
        <Link href="/subscriptions" className="h-12 px-6 rounded-xl font-bold text-sm inline-flex items-center" style={{ background: "var(--brand-primary)", color: "var(--brand-on-primary)" }}>
          See meal plans
        </Link>
      </div>
    );
  }

  return <ManageSubscription view={view} />;
}
