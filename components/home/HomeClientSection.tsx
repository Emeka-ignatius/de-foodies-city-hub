"use client";

import React, { useState } from "react";
import { BentoGrid } from "@/components/bento/BentoGrid";
import { BentoMenuItem } from "@/components/bento/BentoCard";
import { ItemDetailModal } from "@/components/menu/ItemDetailModal";
import { SiteFooter } from "@/components/layout/SiteFooter";

export interface HomeClientSectionProps {
  items: BentoMenuItem[];
  isBranchActive: boolean;
  branchName: string;
}

export const HomeClientSection: React.FC<HomeClientSectionProps> = ({
  items,
  isBranchActive,
  branchName,
}) => {
  const [selectedItem, setSelectedItem] = useState<BentoMenuItem | null>(null);

  return (
    <>
      <BentoGrid
        items={items}
        isBranchActive={isBranchActive}
        branchName={branchName}
        onSelectItem={(item) => setSelectedItem(item)}
      />

      <SiteFooter />

      {/* Screen 02 — Item Detail Modal */}
      <ItemDetailModal
        item={selectedItem}
        onClose={() => setSelectedItem(null)}
      />
    </>
  );
};
