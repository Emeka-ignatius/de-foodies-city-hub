import type { Metadata, Viewport } from "next";
import { appUrl } from "@/lib/mail";
import { BRAND, jsonLd, siteJsonLd } from "@/lib/seo";
import { Montserrat, Inter } from "next/font/google";
import { headers } from "next/headers";
import { auth } from "@/auth";
import { SessionProvider } from "next-auth/react";
import "./globals.css";
import "mapbox-gl/dist/mapbox-gl.css";
import { cn } from "@/lib/utils";
import { Toaster } from "sonner";
import { ClientShell } from "@/components/layout/ClientShell";
import { SiteAnalytics } from "@/components/analytics/SiteAnalytics";
import { MetaPixel } from "@/components/analytics/MetaPixel";
import { Footprints } from "@/components/analytics/Footprints";
import { TrackingNotice } from "@/components/layout/TrackingNotice";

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

const DEFAULT_TITLE = "De-Foodies City Hub | Nigerian Food Delivery in Lagos";
const DEFAULT_DESCRIPTION =
  "Order authentic Nigerian food online in Lagos: jollof rice, fried rice, coconut rice, stir-fry spaghetti, chicken, turkey and made-to-order soups, stews and chicken. Pay with Paystack and track your delivery live.";

export const metadata: Metadata = {
  // Makes every relative URL (canonical, Open Graph image) absolute. Set NEXT_PUBLIC_APP_URL to the live domain.
  metadataBase: new URL(appUrl()),
  title: { default: DEFAULT_TITLE, template: `%s | ${BRAND.name}` },
  description: DEFAULT_DESCRIPTION,
  applicationName: BRAND.name,
  keywords: [
    "Nigerian food delivery Lagos",
    "jollof rice delivery",
    "order food online Lagos",
    "Nigerian restaurant Lagos",
    "fried rice and chicken",
    "egusi soup delivery",
    "stew and chicken delivery Lagos",
    "event catering Lagos",
    "Nigerian meal prep",
  ],
  category: "food",
  openGraph: {
    type: "website",
    siteName: BRAND.name,
    locale: "en_NG",
    title: DEFAULT_TITLE,
    description: DEFAULT_DESCRIPTION,
  },
  twitter: { card: "summary_large_image", title: DEFAULT_TITLE, description: DEFAULT_DESCRIPTION },
  formatDetection: { telephone: true, address: false, email: false },
  // Paste the codes from Google Search Console / Bing Webmaster Tools into these env vars to verify ownership.
  verification: {
    google: process.env.GOOGLE_SITE_VERIFICATION || undefined,
    other: process.env.BING_SITE_VERIFICATION ? { "msvalidate.01": process.env.BING_SITE_VERIFICATION } : undefined,
  },
};

export const viewport: Viewport = { themeColor: BRAND.themeColor };

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const session = await auth();
  // set by proxy.ts while the site is in coming-soon mode
  const bare = (await headers()).get("x-coming-soon") === "1";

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
        // Light theme with a maroon nav
        style={{ colorScheme: "light" }}
      >
        <body className="app-shell">
          {/* Organization + WebSite structured data: tells Google and AI engines who the business is */}
          <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(siteJsonLd()) }} />
          {/* Before ClientShell, so checkout already knows the visitor's source and any code in the link */}
          <SiteAnalytics />
          {/* Meta Pixel for Facebook/Instagram ads: off until NEXT_PUBLIC_META_PIXEL_ID is set */}
          <MetaPixel />
          {/* Our own visitor footprints (Admin → Marketing → Visitors); staff are left out */}
          <Footprints role={session?.user?.role} />
          {/* ClientShell: CartProvider + Navbar (live count) + CartDrawer + page content */}
          <ClientShell
            userEmail={session?.user?.email}
            userRole={session?.user?.role}
            bare={bare}
          >
            {children}
            {/* Inside the shell so it can sit above the cart bar; a notice only, it does not gate any tracking */}
            <TrackingNotice />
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
