import React from "react";
import { StaffShell } from "../../components/admin/StaffShell";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <StaffShell allowed={["ADMIN", "SYSTEM_ADMIN"]} title="Admin Portal">
      {children}
    </StaffShell>
  );
}
