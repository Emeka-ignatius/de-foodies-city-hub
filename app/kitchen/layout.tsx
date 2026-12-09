import React from "react";
import { StaffShell } from "../../components/admin/StaffShell";
import type { Metadata } from "next";
import { NO_INDEX } from "@/lib/seo";

// Private area: keep it out of Google and AI search results.
export const metadata: Metadata = { robots: NO_INDEX };

export default function KitchenLayout({ children }: { children: React.ReactNode }) {
  return (
    <StaffShell allowed={["KITCHEN_STAFF", "ADMIN", "SYSTEM_ADMIN"]} title="Kitchen">
      {children}
    </StaffShell>
  );
}
