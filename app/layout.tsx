import type { Metadata } from "next";
import { Montserrat, Inter } from "next/font/google";
import { auth } from "@/auth";
import { SessionProvider } from "next-auth/react";
import "./globals.css";
import "mapbox-gl/dist/mapbox-gl.css";
import { cn } from "@/lib/utils";
import { Toaster } from "sonner";
import { ClientShell } from "@/components/layout/ClientShell";

const montserrat = Montserrat({
  subsets: ["latin"],
  variable: "--font-montserrat",
  display: "swap",
});

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: "De-Foodies City Hub — Authentic Nigerian Food, Delivered Fresh",
  description:
    "Order authentic Nigerian food online — Jollof Rice, Egusi Soup, Suya, and more. Instant ordering, event catering, and weekly meal plans. Delivered fresh.",
  keywords: ["Nigerian food", "food delivery", "Jollof Rice", "Egusi Soup", "catering", "meal prep"],
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const session = await auth();

  return (
    <SessionProvider session={session}>
      <html
        lang="en"
        data-scroll-behavior="smooth"
        className={cn(
          montserrat.variable,
          inter.variable,
          "h-full antialiased"
        )}
        // Always dark — De-Foodies design system default
        style={{ colorScheme: "dark" }}
      >
        <body className="app-shell">
          {/* ClientShell: CartProvider + Navbar (live count) + CartDrawer + page content */}
          <ClientShell
            userEmail={session?.user?.email}
            userRole={session?.user?.role}
          >
            {children}
          </ClientShell>

          <Toaster
            richColors
            position="bottom-right"
            toastOptions={{
              style: {
                background: "var(--brand-surface-high)",
                border: "1px solid var(--glass-border)",
                color: "var(--brand-on-surface)",
              },
            }}
          />
        </body>
      </html>
    </SessionProvider>
  );
}
