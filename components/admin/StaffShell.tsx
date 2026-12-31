import React from "react";
import Link from "next/link";
import { auth } from "../../auth";
import { homeForRole } from "../../lib/roles";
import { SignOutButton } from "./SignOutButton";
import { StaffNav } from "./StaffNav";

interface StaffShellProps {
  /** Roles allowed into this portal. */
  allowed: string[];
  title: string;
  children: React.ReactNode;
}

const PORTAL_LINKS = [
  { label: "Overview", href: "/admin", roles: ["ADMIN", "SYSTEM_ADMIN"] },
  { label: "Orders", href: "/admin/orders", roles: ["ADMIN", "SYSTEM_ADMIN"] },
  { label: "Pre-orders", href: "/admin/preorders", roles: ["ADMIN", "SYSTEM_ADMIN"] },
  { label: "Marketing", href: "/admin/marketing", roles: ["ADMIN", "SYSTEM_ADMIN"] },
  { label: "Customers", href: "/admin/customers", roles: ["ADMIN", "SYSTEM_ADMIN"] },
  { label: "Promos & seasonal", href: "/admin/promos", roles: ["ADMIN", "SYSTEM_ADMIN"] },
  { label: "Dishes", href: "/admin/catalog", roles: ["ADMIN", "SYSTEM_ADMIN"] },
  { label: "Menu & Pricing", href: "/admin/menu", roles: ["ADMIN", "SYSTEM_ADMIN"] },
  { label: "Branches", href: "/admin/branches", roles: ["ADMIN", "SYSTEM_ADMIN"] },
  { label: "Tables", href: "/admin/tables", roles: ["ADMIN", "SYSTEM_ADMIN"] },
  { label: "Meal-Prep", href: "/admin/meal-prep", roles: ["ADMIN", "SYSTEM_ADMIN"] },
  { label: "Team", href: "/admin/staff", roles: ["ADMIN", "SYSTEM_ADMIN"] },
  { label: "Features", href: "/admin/features", roles: ["SYSTEM_ADMIN"] },
  { label: "Kitchen", href: "/kitchen", roles: ["KITCHEN_STAFF", "ADMIN", "SYSTEM_ADMIN"] },
  { label: "Deliveries", href: "/delivery", roles: ["DELIVERY_AGENT", "ADMIN", "SYSTEM_ADMIN"] },
];

/** Shared guard + chrome for the staff portals (/admin, /kitchen). */
export async function StaffShell({ allowed, title, children }: StaffShellProps) {
  const session = await auth();
  const role = session?.user?.role;

  if (!role || !allowed.includes(role)) {
    const signedIn = !!role;
    return (
      <div className="min-h-screen bg-neutral-950 text-white flex flex-col items-center justify-center p-6 text-center">
        <div className="h-16 w-16 rounded-full bg-red-500/10 border border-red-500/30 text-red-400 flex items-center justify-center text-3xl font-black mb-4">
          🔒
        </div>
        <h1 className="text-2xl font-extrabold">{title} Access Required</h1>
        <p className="mt-2 text-sm text-neutral-400 max-w-md">
          {signedIn
            ? "Your account doesn't have access to this area."
            : "Sign in with a staff account to continue."}
        </p>
        <div className="mt-6 flex items-center gap-4">
          {signedIn ? (
            <Link
              href={homeForRole(role)}
              className="px-5 py-2.5 rounded-xl bg-[#F29F05] text-[#2A0505] text-sm font-extrabold"
            >
              Go to my dashboard
            </Link>
          ) : (
            <Link
              href="/login"
              className="px-5 py-2.5 rounded-xl bg-[#F29F05] text-[#2A0505] text-sm font-extrabold"
            >
              Sign In
            </Link>
          )}
          <Link
            href="/"
            className="px-5 py-2.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-sm font-bold text-white transition-colors"
          >
            Customer Menu
          </Link>
        </div>
      </div>
    );
  }

  const links = PORTAL_LINKS.filter((l) => l.roles.includes(role));

  return (
    <div className="min-h-screen bg-neutral-950 text-white">
      {/* relative + z-50: the small-screen menu hangs below the header, above the page */}
      <header className="relative z-50 border-b border-neutral-800 bg-neutral-900">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <span className="h-8 w-8 shrink-0 rounded-lg bg-[#F29F05] text-[#2A0505] font-black flex items-center justify-center text-sm">
              DF
            </span>
            <span className="font-extrabold text-white text-base whitespace-nowrap">
              {title} <span className="hidden sm:inline xl:hidden text-[#F29F05] text-xs">({role.replace(/_/g, " ")})</span>
            </span>
            {links.length > 1 && (
              <StaffNav links={links.map(({ label, href }) => ({ label, href }))} email={session?.user?.email} />
            )}
          </div>
          <div className="flex shrink-0 items-center gap-4">
            <span className="hidden md:block xl:hidden text-xs text-neutral-500">{session?.user?.email}</span>
            <SignOutButton className="text-xs font-bold whitespace-nowrap text-neutral-400 hover:text-red-400" />
          </div>
        </div>
      </header>
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">{children}</main>
    </div>
  );
}
