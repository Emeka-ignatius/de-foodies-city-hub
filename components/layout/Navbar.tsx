"use client";

import React, { useTransition } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useSession } from "next-auth/react";
import { homeForRole } from "@/lib/roles";
import { logoutAction } from "@/actions/auth";

import { getNavLinks, type NavLink } from "@/constants/nav";

export interface NavbarProps {
  userEmail?: string | null;
  userRole?: string | null;
  cartCount?: number;
  onCartOpen?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  userEmail: propEmail,
  userRole: propRole,
  cartCount = 0,
  onCartOpen,
}) => {
  const { data: session } = useSession();
  const [isLoggingOut, startTransition] = useTransition();
  const pathname = usePathname();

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
    userRole === "KITCHEN_STAFF" ||
    userRole === "DELIVERY_AGENT";

  const isTabActive = (tab: NavLink) => {
    if (tab.matchExact) return pathname === tab.href;
    return pathname.startsWith(tab.href);
  };

  const navLinks = getNavLinks(userRole, !!userEmail);

  return (
    <header
      className="
        theme-maroon border-b border-[var(--glass-border)]
        sticky top-0 z-50
        w-full
      "
      style={{ borderBottom: "1px solid var(--glass-border)" }}>
      <div className="max-w-7xl mx-auto px-5 lg:px-8 h-16 flex items-center justify-between gap-3 sm:gap-6">
        {/* ── Logo ── */}
        <Link
          href="/"
          className="flex items-center gap-2.5 shrink-0 group"
          aria-label="De-Foodies City Hub — home">
          <Image
            src="/assets/de-foodies-logo-trimmed.png"
            alt="De-Foodies City Hub"
            width={240}
            height={109}
            priority
            className="h-11 w-auto transition-transform duration-200 group-hover:scale-105"
          />
        </Link>

        {/* ── Primary Nav Tabs ── */}
        <nav
          className="hidden md:flex items-center gap-1"
          aria-label="Primary navigation">
          {navLinks.map((tab) => {
            const active = isTabActive(tab);
            return (
              <Link
                key={tab.href}
                href={tab.href}
                className={`
                  px-4 py-2 rounded-lg text-sm font-semibold transition-all duration-200
                  ${
                    active
                      ? "text-[var(--brand-on-primary)] bg-[var(--brand-primary)]"
                      : "text-[var(--brand-secondary-text)] hover:text-[var(--brand-on-surface)] hover:bg-[var(--brand-surface-high)]"
                  }
                `}>
                {tab.label}
              </Link>
            );
          })}
        </nav>

        {/* ── Right Controls ── */}
        <div className="flex items-center gap-2 shrink-0">
          {/* Search */}
          <button
            type="button"
            aria-label="Search menu"
            className="
              max-sm:hidden
              h-9 w-9 rounded-lg flex items-center justify-center
              transition-colors duration-200
              hover:bg-[var(--brand-surface-high)]
              text-[var(--brand-secondary-text)] hover:text-[var(--brand-on-surface)]
            ">
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true">
              <circle cx="11" cy="11" r="8" />
              <path d="m21 21-4.35-4.35" />
            </svg>
          </button>

          {/* Cart */}
          <button
            type="button"
            id="cart-trigger"
            aria-label={`Cart — ${cartCount} item${cartCount !== 1 ? "s" : ""}`}
            onClick={onCartOpen}
            className="
              relative h-9 w-9 rounded-xl flex items-center justify-center
              transition-colors duration-200
              hover:bg-[var(--brand-surface-high)]
              text-[var(--brand-secondary-text)] hover:text-[var(--brand-on-surface)]
            ">
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true">
              <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" />
              <line x1="3" y1="6" x2="21" y2="6" />
              <path d="M16 10a4 4 0 0 1-8 0" />
            </svg>
            {cartCount > 0 && (
              <span
                className="
                  absolute -top-1 -right-1
                  h-4 w-4 rounded-full
                  flex items-center justify-center
                  text-[10px] font-black tabular-nums
                "
                style={{
                  background: "var(--brand-primary)",
                  color: "var(--brand-on-primary)",
                }}
                aria-hidden="true">
                {cartCount > 9 ? "9+" : cartCount}
              </span>
            )}
          </button>

          {/* Staff portal shortcut */}
          {isStaff && (
            <Link
              href={homeForRole(userRole)}
              className="
                hidden sm:flex items-center
                h-9 px-3 rounded-xl text-xs font-bold
                transition-colors duration-200
                border border-[var(--brand-outline-variant)]
                text-[var(--brand-secondary-text)] hover:text-[var(--brand-primary)]
                hover:border-[var(--brand-primary)]
              ">
              Staff Portal
            </Link>
          )}

          {/* Auth */}
          {userEmail ? (
            <div className="flex items-center gap-2">
              <span
                className="hidden lg:block text-xs font-medium truncate max-w-[120px]"
                style={{ color: "var(--brand-secondary-text)" }}
                title={userEmail}>
                {userEmail}
              </span>
              <button
                type="button"
                disabled={isLoggingOut}
                onClick={handleLogout}
                className="
                  h-9 px-3 rounded-lg text-xs font-semibold
                  transition-colors duration-200
                  text-[var(--brand-secondary-text)]
                  hover:text-[var(--brand-error)] hover:bg-red-500/10
                  disabled:opacity-50 disabled:cursor-not-allowed
                ">
                {isLoggingOut ? "..." : "Sign Out"}
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-1">
              {/* An account is optional now, so signing in stays one tap away without getting in the way of ordering */}
              <Link
                href="/login"
                className="
                  h-9 px-2.5 sm:px-3 inline-flex items-center rounded-lg text-xs sm:text-sm font-semibold
                  transition-colors duration-200
                  text-[var(--brand-secondary-text)] hover:text-[var(--brand-on-surface)]
                ">
                Sign in
              </Link>
              {/* Straight to the menu: no account needed to order */}
              <Link
                href="/"
                className="
                py-2 px-3 sm:px-4 rounded-xl text-sm font-bold
                  transition-all duration-200
                  hover:opacity-90 active:scale-95
                "
                style={{
                  background: "var(--brand-primary)",
                  color: "var(--brand-on-primary)",
                }}>
                Order Now
              </Link>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
