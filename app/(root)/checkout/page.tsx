import { NO_INDEX } from "@/lib/seo";
import { Metadata } from "next";
import { CheckoutClient } from "@/components/checkout/CheckoutClient";
import { auth } from "@/auth";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getEnabledFulfillmentTypes } from "@/lib/features";

export const metadata: Metadata = {
  title: "Secure Checkout",
  robots: NO_INDEX,
  description: "Complete your order fulfillment and payment securely.",
};

export default async function CheckoutPage() {
  const session = await auth();

  if (!session?.user) {
    redirect("/sign-up?callbackUrl=/checkout");
  }

  // Real, open branches (this used to be a hardcoded dummy list)
  const branches = await db.branch.findMany({
    where: { isActive: true },
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });

  const fulfillmentTypes = await getEnabledFulfillmentTypes();

  return (
    <CheckoutClient
      branches={branches}
      fulfillmentTypes={fulfillmentTypes}
      userEmail={session.user.email}
      paystackPublicKey={
        process.env.NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY ||
        process.env.PAYSTACK_PUBLIC_KEY ||
        ""
      }
    />

  );
}
