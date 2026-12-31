/**
 * "Coming soon" mode: while COMING_SOON=true the public site shows only the coming-soon page, but the owner
 * and staff can still sign in and use the portals to get everything ready.
 */

/** Paths that keep working in coming-soon mode (everything else shows the coming-soon page). */
const OPEN_PREFIXES = [
  "/coming-soon",
  // sign-in and password setup for the owner and staff (there is deliberately no /sign-up)
  "/login",
  "/forgot-password",
  "/reset-password",
  // legal and contact pages must always be reachable
  "/privacy-policy",
  "/terms",
  "/contact",
  "/.well-known",
  // staff portals
  "/admin",
  "/kitchen",
  "/delivery",
  // sign-in, payment webhook, cron, uploads and live feeds are not pages
  "/api",
  // the link-preview image for WhatsApp, X, Facebook and search (robots.txt, sitemap.xml and llms.txt have a file
  // extension, so proxy.ts already lets them through)
  "/opengraph-image",
];

/**
 * Public landing pages that stay live in coming-soon mode, without the cart and navbar (they only take requests,
 * never payments). Being live before launch lets Google index them and lets them collect leads.
 */
const STANDALONE_PAGES = ["/soups", "/catering"];

export function isStandalonePage(pathname: string): boolean {
  // Dish pages (/menu/jollof-rice) too: they only link to the pre-order menu, never take payment themselves.
  if (/^\/menu\/[a-z0-9-]+\/?$/.test(pathname)) return true;
  return STANDALONE_PAGES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

export function isComingSoonOn(value: string | undefined = process.env.COMING_SOON): boolean {
  return (value ?? "").trim().toLowerCase() === "true";
}

/** True when this path should be replaced by the coming-soon page. */
export function shouldShowComingSoon(pathname: string): boolean {
  if (isStandalonePage(pathname)) return false;
  return !OPEN_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}
