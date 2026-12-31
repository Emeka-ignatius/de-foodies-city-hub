import React, { Suspense } from "react";
import type { Metadata } from "next";
import { HomeClientSection } from "../components/home/HomeClientSection";
import { FirstOrderOffer } from "../components/home/FirstOrderOffer";
import { GoogleReviews } from "../components/reviews/GoogleReviews";
import { getPublicMenuCatalog } from "../lib/menu-service";
import { getHomepagePromos } from "../lib/homepage-promos";
import { jsonLd, restaurantJsonLd } from "../lib/seo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  // "absolute" skips the "| De-Foodies City Hub" template: the brand is already in the title.
  title: { absolute: "Order Nigerian Food Online in Lagos | De-Foodies City Hub" },
  description:
    "Jollof rice, fried rice, coconut rice, stir-fry spaghetti, chicken, turkey and plantain, delivered fresh in Lagos. See prices in naira, pay with Paystack and track your order live.",
  alternates: { canonical: "/" },
};

export default async function Home() {
  const [{ items, isBranchActive, branchName, status }, promos] = await Promise.all([getPublicMenuCatalog(), getHomepagePromos()]);

  return (
    <>
      {/* Restaurant + full menu with prices, so search and AI engines can answer "where to order jollof in Lagos" */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(restaurantJsonLd(items)) }} />
      {/* The page had no H1. Kept visually hidden so the design is unchanged; see docs/MARKETING-SEO-PLAYBOOK.md for a visible version. */}
      <h1 className="sr-only">Nigerian food delivery in Lagos: order jollof rice, fried rice, chicken and more online</h1>
      <HomeClientSection
        items={items}
        isBranchActive={isBranchActive}
        branchName={branchName}
        status={status}
        promos={promos}
        // Streamed in behind the page, so a slow Google or offer lookup never holds up the menu
        offerSlot={<Suspense fallback={null}><FirstOrderOffer /></Suspense>}
        reviewsSlot={<Suspense fallback={null}><GoogleReviews /></Suspense>}
      />
    </>
  );
}
