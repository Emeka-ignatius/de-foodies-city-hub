"use client";

/**
 * ClientShell — wraps all client-side providers and overlays
 * that need to live in the root layout but can't run server-side.
 *
 * This component:
 *  1. Provides CartProvider to the whole tree
 *  2. Renders CartDrawer (always in the DOM, visibility toggled via CSS)
 *  3. Passes live cartCount + toggleCart to Navbar
 */

import React from "react";
import { usePathname } from "next/navigation";
import { PORTAL_PREFIXES } from "@/lib/roles";
import { cartBarHidden } from "@/lib/cart-bar";
import { CartProvider, useCart } from "@/lib/cart-store";
import { CartDrawer } from "@/components/cart/CartDrawer";
import { FloatingCartBanner } from "@/components/cart/FloatingCartBanner";
import { MobileTicket } from "@/components/cart/MobileTicket";
import { Navbar } from "@/components/layout/Navbar";
import { IClientShellProps } from "@/lib/types";

/** Inner component that can consume the cart context */
const ShellInner: React.FC<IClientShellProps> = ({
  children,
  userEmail,
  userRole,
  bare,
}) => {
  const { itemCount, openCart } = useCart();
  const pathname = usePathname();
  const inPortal = PORTAL_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));

  // Staff portals bring their own chrome: no customer navbar, cart or banner there.
  if (inPortal || bare || pathname.startsWith("/coming-soon")) return <main className="app-shell-content">{children}</main>;

  return (
    <>
      <Navbar
        userEmail={userEmail}
        userRole={userRole}
        cartCount={itemCount}
        onCartOpen={openCart}
      />
      {/* Room under the page for the cart bar, so it never sits on top of the last button or form field */}
      <main className={`app-shell-content ${itemCount > 0 && !cartBarHidden(pathname) ? "pb-28" : ""}`}>
        {children}
        {/* Phones: the cart is a paper ticket (inside main, so opening it can pause the page's scrolling) */}
        <MobileTicket />
      </main>
      {/* Desktop and tablets in landscape keep the side drawer and floating bar */}
      <div className="max-lg:hidden">
        <CartDrawer />
        <FloatingCartBanner />
      </div>
    </>
  );
};

export const ClientShell: React.FC<IClientShellProps> = (props) => {
  return (
    <CartProvider>
      <ShellInner {...props} />
    </CartProvider>
  );
};
