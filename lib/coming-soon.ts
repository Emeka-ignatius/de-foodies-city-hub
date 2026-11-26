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
  // staff portals
  "/admin",
  "/kitchen",
  "/delivery",
  // sign-in, payment webhook, cron, uploads and live feeds are not pages
  "/api",
];

export function isComingSoonOn(value: string | undefined = process.env.COMING_SOON): boolean {
  return (value ?? "").trim().toLowerCase() === "true";
}

/** True when this path should be replaced by the coming-soon page. */
export function shouldShowComingSoon(pathname: string): boolean {
  return !OPEN_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}
