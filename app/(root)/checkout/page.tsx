import { NO_INDEX } from "@/lib/seo";
import { Metadata } from "next";
import { CheckoutClient } from "@/components/checkout/CheckoutClient";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { getEnabledFulfillmentTypes } from "@/lib/features";

export const metadata: Metadata = {
  title: "Secure Checkout",
  robots: NO_INDEX,
  description: "Complete your order fulfillment and payment securely.",
};

export default async function CheckoutPage() {
  // No account needed to order: a visitor without one checks out as a guest and is offered to save their details after paying.
  const session = await auth();

  // Real, open branches (this used to be a hardcoded dummy list)
  const branches = await db.branch.findMany({
    where: { isActive: true },
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });

  const fulfillmentTypes = await getEnabledFulfillmentTypes();

  // A signed-in customer's details are filled in for them (the server still reads them from the account).
  const account = session?.user?.id
    ? await db.user.findUnique({ where: { id: session.user.id }, select: { name: true, email: true, phone: true } })
    : null;

  return (
    <CheckoutClient
      branches={branches}
      fulfillmentTypes={fulfillmentTypes}
      account={account ? { name: account.name ?? "", email: account.email, phone: account.phone ?? "" } : null}
      paystackPublicKey={
        process.env.NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY ||
        process.env.PAYSTACK_PUBLIC_KEY ||
        ""
      }
    />
  );
}
