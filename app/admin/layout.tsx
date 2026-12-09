import React from "react";
import { StaffShell } from "../../components/admin/StaffShell";
import type { Metadata } from "next";
import { NO_INDEX } from "@/lib/seo";

// Private area: keep it out of Google and AI search results.
export const metadata: Metadata = { robots: NO_INDEX };

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <StaffShell allowed={["ADMIN", "SYSTEM_ADMIN"]} title="Admin Portal">
      {children}
    </StaffShell>
  );
}
