import React from "react";
import { logoutAction } from "../../actions/auth";

/** One-click sign out (no NextAuth confirmation page). Works inside server components. */
export function SignOutButton({ className }: { className?: string }) {
  return (
    <form action={logoutAction}>
      <button type="submit" className={className ?? "text-xs font-bold text-neutral-400 hover:text-red-400"}>
        Sign Out
      </button>
    </form>
  );
}
