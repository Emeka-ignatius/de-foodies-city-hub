import React from "react";
import { HomeClientSection } from "../components/home/HomeClientSection";
import { getPublicMenuCatalog } from "../lib/menu-service";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "De-Foodies City Hub — Order Authentic Nigerian Food Online",
  description:
    "Browse our full menu of jollof, fried and coconut rice, spaghetti, proteins and extras. Fast delivery, pickup, and dine-in. Start your order today.",
};

export default async function Home() {
  const { items, isBranchActive, branchName } = await getPublicMenuCatalog();

  return (
    <HomeClientSection
      items={items}
      isBranchActive={isBranchActive}
      branchName={branchName}
    />
  );
}
