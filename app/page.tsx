import React from "react";
import { Navbar } from "../components/layout/Navbar";
import { HeroSection } from "../components/home/HeroSection";
import { HomeClientSection } from "../components/home/HomeClientSection";
import { getPublicMenuCatalog } from "../lib/menu-service";
import { auth } from "../auth";

export const dynamic = "force-dynamic";

export default async function Home() {
  const { items, isBranchActive, branchName } = await getPublicMenuCatalog();

  return (
    <main className="min-h-screen bg-neutral-950 text-white selection:bg-amber-400 selection:text-neutral-950">
     
      <HeroSection
        branchName={branchName}
        isBranchActive={isBranchActive}
      />

      <HomeClientSection
        items={items}
        isBranchActive={isBranchActive}
        branchName={branchName}
      />
    </main>
  );
}
