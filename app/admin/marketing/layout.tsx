import React from "react";
import { MarketingTabs } from "@/components/admin/MarketingTabs";

/** Tabs only. Each page checks the role itself before loading anything (lib/page-guard.ts). */
export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="space-y-6">
      <MarketingTabs />
      {children}
    </div>
  );
}
