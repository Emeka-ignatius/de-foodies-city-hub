import type { Metadata } from "next";
import Link from "next/link";
import { auth } from "@/auth";
import { NO_INDEX } from "@/lib/seo";
import { ReferralCard } from "@/components/tracking/ReferralCard";
import { getReferralSettings, myReferrals } from "@/lib/referral-service";

export const metadata: Metadata = {
  title: "Refer a friend",
  robots: NO_INDEX,
  description: "Share your De-Foodies code: your friend gets money off their first order, and you get money off your next one.",
};

export const dynamic = "force-dynamic";

const naira = (n: number) => `₦${n.toLocaleString("en-NG")}`;
const text = { color: "var(--brand-secondary-text)" };
const button = "inline-flex h-11 items-center rounded-xl px-5 text-sm font-bold";
const primary = { background: "var(--brand-primary)", color: "var(--brand-on-primary)" };

/**
 * One place to find your referral code. Signed-in customers who have ordered see it here; guests are told where
 * theirs is (the "enjoy your meal" email and their order's tracking page), since they have no account to show it in.
 */
function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="max-w-2xl mx-auto px-4 py-12">
      <h1 className="font-heading font-bold text-3xl mb-3" style={{ color: "var(--brand-on-surface)" }}>
        Refer a friend
      </h1>
      {children}
    </div>
  );
}

export default async function ReferPage() {
  const [session, settings] = await Promise.all([auth(), getReferralSettings()]);

  if (!settings.enabled) {
    return (
      <Shell>
        <p className="text-sm leading-relaxed" style={text}>
          Our refer-a-friend offer isn&apos;t running right now. Keep an eye on our page for the next one.
        </p>
        <Link href="/" className={`${button} mt-6`} style={primary}>
          Browse the menu
        </Link>
      </Shell>
    );
  }

  const how = (
    <p className="text-sm leading-relaxed mb-6" style={text}>
      Share your code with a friend. They get {naira(settings.friendAmount)} off their first order
      {settings.minOrder ? ` of ${naira(settings.minOrder)} or more` : ""}, and once it&apos;s delivered we email you {naira(settings.rewardAmount)} off your next one.
    </p>
  );

  const user = session?.user;
  if (!user) {
    return (
      <Shell>
        {how}
        <div className="rounded-xl border border-[var(--glass-border)] p-5" style={{ background: "var(--brand-surface)", color: "var(--brand-on-surface)" }}>
          <p className="font-bold">Where to find your code</p>
          <ul className="mt-2 list-disc pl-5 text-sm leading-relaxed" style={text}>
            <li>In the &quot;enjoy your meal&quot; email we send when your order arrives.</li>
            <li>On your order&apos;s tracking page, once it&apos;s delivered (the link is in your order emails).</li>
          </ul>
          <p className="mt-3 text-sm" style={text}>Have an account? Sign in and it&apos;s right here.</p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Link href="/login?callbackUrl=%2Frefer" className={button} style={primary}>
              Sign in
            </Link>
            <Link href="/" className={`${button} border border-[var(--brand-outline-variant)]`}>
              Order first
            </Link>
          </div>
        </div>
      </Shell>
    );
  }

  const { offer, rewards } = await myReferrals(user);
  return (
    <Shell>
      {how}
      <ReferralCard offer={offer} rewards={rewards} />
      {!offer && (
        <p className="text-sm leading-relaxed" style={text}>
          Your code arrives with your first order. <Link href="/" className="font-bold underline">Order now</Link> and it&apos;ll be waiting here.
        </p>
      )}
    </Shell>
  );
}
