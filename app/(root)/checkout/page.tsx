import { Metadata } from "next";
import { CheckoutClient } from "@/components/checkout/CheckoutClient";
import { auth } from "@/auth";
import { redirect } from "next/navigation";

export const metadata: Metadata = {
  title: "Secure Checkout | De-Foodies City Hub",
  description: "Complete your order fulfillment and payment securely.",
};

export default async function CheckoutPage() {
  const session = await auth();

  if (!session?.user) {
    redirect("/sign-up?callbackUrl=/checkout");
  }

  return (
    <CheckoutClient
      userEmail={session.user.email}
      paystackPublicKey={
        process.env.NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY ||
        process.env.PAYSTACK_PUBLIC_KEY ||
        ""
      }
    />

  );
}
