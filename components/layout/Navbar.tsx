"use client";

import React, { useTransition } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { logoutAction } from "@/actions/auth";
import { Button } from "@/components/ui/button";

export interface NavbarProps {
  userEmail?: string | null;
  userRole?: string | null;
  cartCount?: number;
}

export const Navbar: React.FC<NavbarProps> = ({
  userEmail: propEmail,
  userRole: propRole,
  cartCount = 0,
}) => {
  const { data: session } = useSession();
  const [isLoggingOut, startTransition] = useTransition();

  const userEmail = propEmail || session?.user?.email;
  const userRole = propRole || session?.user?.role;

  const handleLogout = () => {
    startTransition(async () => {
      await logoutAction();
    });
  };

  const isStaff =
    userRole === "ADMIN" ||
    userRole === "SYSTEM_ADMIN" ||
    userRole === "KITCHEN_STAFF";

  return (
    <header className="sticky top-0 z-50 border-b border-neutral-800/80 bg-neutral-950/80 backdrop-blur-xl">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-20 flex items-center justify-between">
        <Link href="/" className="flex items-center gap-3 group">
          <div className="h-10 w-10 rounded-xl bg-linear-to-br from-amber-400 to-orange-500 flex items-center justify-center font-black text-neutral-950 text-xl shadow-lg shadow-amber-500/20 group-hover:scale-105 transition-transform">
            DF
          </div>
          <div>
            <span className="font-extrabold text-xl tracking-tight text-white block leading-none">
              De-Foodies <span className="text-amber-400">City Hub</span>
            </span>
            <span className="text-[10px] uppercase tracking-widest text-neutral-400 font-bold">
              Instant Culinary Discovery
            </span>
          </div>
        </Link>

        <nav className="hidden md:flex items-center gap-8 text-sm font-semibold text-neutral-300">
          <Link href="/" className="hover:text-amber-400 transition-colors">
            Menu Catalog
          </Link>
          <Link
            href="#combos"
            className="hover:text-amber-400 transition-colors">
            Signature Combos
          </Link>
          <Link
            href="#locations"
            className="hover:text-amber-400 transition-colors">
            Hub Locations
          </Link>
        </nav>

        <div className="flex items-center gap-4">
          {/* Cart trigger badge */}
          <Button
            type="button"
            variant="outline"
            className="relative flex items-center gap-2 h-10 px-4 rounded-xl bg-neutral-900 border-neutral-800 hover:border-neutral-700 hover:bg-neutral-800 text-sm font-bold text-white transition-all shadow-sm">
            <span>Basket</span>
            {cartCount > 0 && (
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-amber-400 text-neutral-950 text-xs font-black">
                {cartCount}
              </span>
            )}
          </Button>

          {/* User Auth / Admin Portal controls */}
          {userEmail ? (
            <div className="flex items-center gap-3">
              {isStaff && (
                <Link
                  href="/admin"
                  className="px-3.5 py-1.5 rounded-full bg-amber-400/10 border border-amber-400/30 text-amber-400 text-xs font-extrabold hover:bg-amber-400/20 transition-all">
                  Staff Portal
                </Link>
              )}
              <div className="hidden sm:block text-right">
                <p className="text-xs font-bold text-white leading-none">
                  {userEmail}
                </p>
                <p className="text-[10px] text-neutral-400 uppercase tracking-wider">
                  {userRole || "Customer"}
                </p>
              </div>
              <Button
                type="button"
                variant="ghost"
                disabled={isLoggingOut}
                onClick={handleLogout}
                className="h-8 px-2.5 rounded-lg text-xs font-semibold text-neutral-400 hover:text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer">
                {isLoggingOut ? "..." : "Sign Out"}
              </Button>
            </div>
          ) : (
            <Link
              href="/login"
              className="px-4 py-2 rounded-xl bg-linear-to-r from-amber-400 to-orange-500 text-neutral-950 text-sm font-extrabold hover:opacity-90 transition-opacity shadow-md shadow-amber-500/10">
              Sign In
            </Link>
          )}
        </div>
      </div>
    </header>
  );
};
