import React from "react";
import Link from "next/link";
import { auth } from "../../auth";
import { homeForRole } from "../../lib/roles";
import { SignOutButton } from "../../components/admin/SignOutButton";
import type { Metadata } from "next";
import { NO_INDEX } from "@/lib/seo";

// Private area: keep it out of Google and AI search results.
export const metadata: Metadata = { robots: NO_INDEX };

export default async function DeliveryLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();
  const role = session?.user?.role;
  const allowed = role === "DELIVERY_AGENT" || role === "ADMIN" || role === "SYSTEM_ADMIN";

  if (!allowed) {
    return (
      <div className="min-h-screen bg-[#121212] text-white flex flex-col items-center justify-center p-6 text-center">
        <h1 className="text-2xl font-extrabold">Delivery Access Required</h1>
        <p className="mt-2 text-base text-[#7A767B] max-w-md">
          {role ? "Your account doesn't have access to deliveries." : "Sign in with a delivery agent account to see your deliveries."}
        </p>
        <Link
          href={role ? homeForRole(role) : "/login?callbackUrl=/delivery"}
          className="mt-6 h-14 px-8 rounded-2xl bg-[#F29F05] text-[#2A0505] text-lg font-extrabold inline-flex items-center"
        >
          {role ? "Go to my dashboard" : "Sign In"}
        </Link>
      </div>
    );
  }

  // riders have no admin portal, so only admins get the way back to it
  const isAdmin = role === "ADMIN" || role === "SYSTEM_ADMIN";

  return (
    <div className="min-h-screen bg-[#121212] text-white">
      <header className="h-14 px-4 flex items-center justify-between border-b border-white/10">
        <span className="font-extrabold text-lg whitespace-nowrap">
          <span className="text-[#F29F05]">DF</span> Deliveries
        </span>
        <div className="flex items-center gap-4 whitespace-nowrap">
          {isAdmin && (
            <Link href="/admin" className="text-sm font-bold text-[#F29F05]">
              ← Admin
            </Link>
          )}
          {/* admins have no room for both links on a phone; the way back to the admin matters more */}
          <Link href="/" className={`text-sm font-bold text-[#7A767B] ${isAdmin ? "hidden sm:inline" : ""}`}>
            Customer View ↗
          </Link>
          <SignOutButton className="text-sm font-bold text-[#7A767B] hover:text-red-400" />
        </div>
      </header>
      <main className="max-w-2xl mx-auto px-4 py-6">{children}</main>
    </div>
  );
}
