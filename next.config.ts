import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV !== "production";

/**
 * Content-Security-Policy: the browser only runs scripts, loads frames and talks to servers listed here, so injected
 * HTML can't pull in an attacker's script or post data elsewhere.
 * - Paystack: inline checkout script + its iframe + its API.
 * - Mapbox: order-tracking map (tiles, styles, telemetry, web worker from a blob).
 * - Meta Pixel: its script from connect.facebook.net, events sent to www.facebook.com (images are already allowed).
 * - 'unsafe-inline' scripts: Next's App Router inlines its bootstrap scripts. Moving to per-request nonces would drop
 *   this, at the cost of making every page dynamic (tracked in docs/SECURITY_OBSERVATIONS.md).
 */
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' https://js.paystack.co https://connect.facebook.net${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline' https://paystack.com https://*.paystack.com",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  `connect-src 'self' https://api.paystack.co https://*.paystack.co https://*.paystack.com https://api.mapbox.com https://*.tiles.mapbox.com https://events.mapbox.com https://www.facebook.com https://connect.facebook.net${isDev ? " ws: http://localhost:*" : ""}`,
  "frame-src https://checkout.paystack.com https://*.paystack.com https://*.paystack.co",
  "worker-src 'self' blob:",
  "child-src 'self' blob:",
  "media-src 'self'",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(isDev ? [] : ["upgrade-insecure-requests"]),
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  // Browsers only ever use HTTPS for this site (2 years, ready for the HSTS preload list).
  ...(isDev ? [] : [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" }]),
  { key: "X-Content-Type-Options", value: "nosniff" },
  // Older browsers that ignore frame-ancestors: never render this site inside someone else's frame (clickjacking).
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // Location is used by the tracking map on our own pages; nothing else is needed.
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(self), payment=(self), usb=(), interest-cohort=()" },
  // Keeps other sites' windows from scripting ours, while still letting the Paystack popup report back.
  { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
  { key: "Cross-Origin-Resource-Policy", value: "same-site" },
  { key: "X-DNS-Prefetch-Control", value: "on" },
  { key: "X-Permitted-Cross-Domain-Policies", value: "none" },
];

const nextConfig: NextConfig = {
  // Don't advertise the framework ("X-Powered-By: Next.js") to scanners.
  poweredByHeader: false,
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // Email apps (Zoho Mail, Outlook on the web…) load our logo and dish photos from another site. "same-site" would
      // block them, so public images may be shown anywhere. They are public files; nothing private is served here.
      { source: "/assets/:path*", headers: [{ key: "Cross-Origin-Resource-Policy", value: "cross-origin" }] },
      // API answers carry personal and order data: never let a browser or shared proxy cache them.
      { source: "/api/:path*", headers: [{ key: "Cache-Control", value: "no-store, max-age=0" }] },
    ];
  },
  // Old link from the navbar and menu: send anyone (and any search result) to the real catering page.
  async redirects() {
    return [{ source: "/events", destination: "/catering", permanent: true }];
  },
  images: {
    // The image optimizer has had remote-code-execution bugs tied to SVG and AVIF input. Only serve WebP, never
    // optimize SVG, and make any direct hit on an optimized file download rather than render.
    formats: ["image/webp"],
    dangerouslyAllowSVG: false,
    contentDispositionType: "attachment",
    remotePatterns: [
      {
        protocol: "https",
        hostname: "lh3.googleusercontent.com",
      },
      {
        protocol: "https",
        hostname: "images.unsplash.com",
      },
      {
        protocol: "https",
        hostname: "res.cloudinary.com",
      },
      {
        // Dish photos uploaded from the admin (Vercel Blob)
        protocol: "https",
        hostname: "*.public.blob.vercel-storage.com",
      },
    ],
  },
};

export default nextConfig;
