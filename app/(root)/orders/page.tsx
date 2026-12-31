import { NO_INDEX } from "@/lib/seo";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/auth";
import { TrackingClient } from "@/components/tracking/TrackingClient";
import { ReferralCard } from "@/components/tracking/ReferralCard";
import { ConfirmEmailPrompt } from "@/components/auth/ConfirmEmailPrompt";
import { db } from "@/lib/db";
import { isRealCustomerEmail } from "@/lib/order-emails";
import { myReferrals, referralOfferForOrder } from "@/lib/referral-service";
import { getTrackingSnapshot, listMyOrders } from "@/lib/order-service";
import type { ITrackingOrderSnapshot } from "@/lib/types";

export const metadata: Metadata = {
  title: "Order Tracking",
  robots: NO_INDEX,
  description: "Track your De-Foodies order status in real-time.",
};

export const dynamic = "force-dynamic";

export default async function OrderTrackingPage({
  searchParams,
}: {
  searchParams: Promise<{ o?: string; t?: string }>;
}) {
  const session = await auth();
  const { o, t } = await searchParams;
  // A guest has no account: their order link carries a signature (t) that opens just that order.
  const guestToken = typeof t === "string" && t ? t : undefined;
  if (!session?.user && !(o && guestToken)) {
    redirect(`/login?callbackUrl=${encodeURIComponent(o ? `/orders?o=${o}` : "/orders")}`);
  }

  if (o) {
    const snapshot = await getTrackingSnapshot(o, session?.user ?? null, guestToken);
    if (!snapshot) notFound();
    const placedAt = new Date(snapshot.placedAt).toLocaleString("en-NG", {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
    // Food has arrived: the happiest moment to ask them to share. Only for the customer (staff opening it see none).
    const isCustomer = !session?.user || session.user.role === "CUSTOMER";
    const referral = isCustomer && snapshot.status === "delivered" ? await referralOfferForOrder(snapshot.orderNumber) : null;
    return (
      <>
        <TrackingClient
          initialSnapshot={{ ...snapshot, placedAt } as unknown as ITrackingOrderSnapshot}
          guestToken={session?.user ? undefined : guestToken}
        />
        {referral && (
          <div id="refer" className="max-w-2xl mx-auto px-4 pb-12">
            <ReferralCard offer={referral} rewards={[]} />
          </div>
        )}
      </>
    );
  }

  const [orders, referrals, me] = await Promise.all([
    listMyOrders(session!.user.id),
    myReferrals(session!.user),
    db.user.findUnique({ where: { id: session!.user.id }, select: { email: true, emailVerifiedAt: true } }),
  ]);
  const needsEmailCheck = !!me && !me.emailVerifiedAt && session!.user.role === "CUSTOMER" && isRealCustomerEmail(me.email);
  return (
    <div className="max-w-2xl mx-auto px-4 py-12">
      <h1 className="font-heading font-bold text-3xl mb-6" style={{ color: "var(--brand-on-surface)" }}>
        My Orders
      </h1>
      {needsEmailCheck && <ConfirmEmailPrompt email={me.email} />}
      <ReferralCard offer={referrals.offer} rewards={referrals.rewards} />
      {orders.length === 0 ? (
        <p style={{ color: "var(--brand-secondary-text)" }}>
          No orders yet. <Link href="/" className="underline">Browse the menu</Link>
        </p>
      ) : (
        <ul className="space-y-3">
          {orders.map((ord) => (
            <li key={ord.orderNumber}>
              <Link
                href={`/orders?o=${encodeURIComponent(ord.orderNumber)}`}
                className="flex items-center justify-between rounded-xl p-4 border border-[var(--glass-border)]"
                style={{ background: "var(--brand-surface)", color: "var(--brand-on-surface)" }}
              >
                <span className="font-bold">#{ord.orderNumber}</span>
                <span className="text-xs uppercase">{ord.status.replace(/_/g, " ")}</span>
                <span className="text-sm">₦{Number(ord.totalAmount).toLocaleString()}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
