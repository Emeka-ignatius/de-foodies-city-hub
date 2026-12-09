import type { Metadata } from "next";
import Image from "next/image";
import { jsonLd, restaurantJsonLd } from "@/lib/seo";
import Link from "next/link";
import { PreorderExperience } from "@/components/preorder/PreorderExperience";
import { getFoundingStats, getPreorderMenu } from "@/lib/preorder-service";
import { getPreorderConfig } from "@/lib/preorder-config";
import { isComingSoonOn } from "@/lib/coming-soon";
import { businessWhatsApp } from "@/lib/whatsapp";
import { TAX_RATE } from "@/lib/pricing";
import { appUrl } from "@/lib/mail";

export const metadata: Metadata = {
  title: { absolute: "Nigerian Food Delivery in Lagos, Opening Soon | De-Foodies City Hub" },
  description:
    "Pre-order authentic Nigerian food in Lagos: jollof rice, fried rice, coconut rice, chicken, turkey and made-to-order soups. Pay now with Paystack, we deliver from opening day or refund you in full.",
  // Every public URL shows this page while COMING_SOON=true, so all of them point Google at the home page.
  alternates: { canonical: "/" },
  openGraph: {
    title: "De-Foodies City Hub: Nigerian food delivery in Lagos, opening soon",
    description: "Pick your meal and pay now. We deliver from opening day, and refund you in full if we can't.",
  },
};

// Founding-spot counts and the menu change as people order, so this page is never cached.
export const dynamic = "force-dynamic";

/**
 * The coming-soon page is a working pre-order page: the whole site is closed to the public (proxy.ts shows this for
 * every public URL while COMING_SOON=true), but people can already build an order, pay, and reach us on WhatsApp.
 */
export default async function ComingSoonPage() {
  // Reached directly while the site is open (not coming-soon): nothing to pre-order.
  if (!isComingSoonOn()) {
    return (
      <div className="theme-maroon min-h-[100dvh] flex flex-col items-center justify-center px-6 text-center" style={{ background: "var(--brand-bg)", color: "var(--brand-on-surface)" }}>
        <Image src="/assets/de-foodies-logo-trimmed.png" alt="De-Foodies City Hub" width={240} height={109} className="h-14 w-auto" />
        <h1 className="mt-8 font-heading font-black text-3xl">We&apos;re open.</h1>
        <Link href="/" className="mt-6 h-12 px-6 rounded-xl inline-flex items-center font-heading font-bold" style={{ background: "var(--brand-primary)", color: "var(--brand-on-primary)" }}>
          See the menu
        </Link>
      </div>
    );
  }

  const config = getPreorderConfig();
  const [menu, stats] = await Promise.all([getPreorderMenu(), getFoundingStats(config.foundingSpots)]);

  const schemaItems = menu.map((d) => ({
    id: d.id,
    title: d.title,
    description: d.description,
    basePrice: String(d.price),
    imageUrl: d.imageUrl,
    category: { name: d.category, slug: d.category },
  }));

  return (
    <>
    {/* Restaurant + menu with prices: the pre-order page is what Google and AI engines see until launch */}
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(restaurantJsonLd(schemaItems)) }} />
    <PreorderExperience
      menu={menu}
      areas={config.areas}
      openingNote={config.openingNote}
      foundingSpots={config.foundingSpots}
      foundingTaken={stats.taken}
      foundingPerk={config.foundingPerk}
      taxRate={TAX_RATE}
      paystackKey={process.env.NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY || process.env.PAYSTACK_PUBLIC_KEY || ""}
      businessWhatsApp={businessWhatsApp()}
      siteUrl={appUrl()}
    />
    </>
  );
}
