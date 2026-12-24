import { NO_INDEX } from "@/lib/seo";
import { Metadata } from "next";
import { CheckoutClient } from "@/components/checkout/CheckoutClient";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { getEnabledFulfillmentTypes } from "@/lib/features";
import { hoursText, openStatus, whenText } from "@/lib/branch-hours";
import { hoursWithPause, takesOrders } from "@/lib/branch-pause";
import { getSiteStatus } from "@/lib/branch-pause-service";

export const metadata: Metadata = {
  title: "Secure Checkout",
  robots: NO_INDEX,
  description: "Complete your order fulfillment and payment securely.",
};

export default async function CheckoutPage() {
  // No account needed to order: a visitor without one checks out as a guest and is offered to save their details after paying.
  const session = await auth();

  // Branches taking orders, with whether each is cooking right now (the server checks again when the order is placed).
  const now = new Date();
  const all = await db.branch.findMany({
    where: { isActive: true },
    orderBy: { createdAt: "asc" },
    select: { id: true, name: true, address: true, openDays: true, opensAt: true, closesAt: true, isActive: true, pauseMode: true, pausedUntil: true, pauseNote: true },
  });
  // A stopped branch can't be chosen at all; one paused "for later" is listed as closed, to be cooked when it reopens.
  const rows = all.filter((b) => takesOrders(b, now));
  const branches = rows.map((b) => {
    const st = openStatus(hoursWithPause(b, now), now);
    return {
      id: b.id,
      name: b.name,
      address: b.address,
      hoursText: hoursText(b),
      open: st.open,
      statusText: st.text,
      nextText: !st.open && st.next ? whenText(st.next, now) : null,
    };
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
      initialStatus={await getSiteStatus(now)}
      account={account ? { name: account.name ?? "", email: account.email, phone: account.phone ?? "" } : null}
      paystackPublicKey={
        process.env.NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY ||
        process.env.PAYSTACK_PUBLIC_KEY ||
        ""
      }
    />
  );
}
