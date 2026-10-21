import React from "react";
import { StaffShell } from "../../components/admin/StaffShell";

export default function KitchenLayout({ children }: { children: React.ReactNode }) {
  return (
    <StaffShell allowed={["KITCHEN_STAFF", "ADMIN", "SYSTEM_ADMIN"]} title="Kitchen">
      {children}
    </StaffShell>
  );
}
