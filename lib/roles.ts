export type AppRole = "SYSTEM_ADMIN" | "ADMIN" | "KITCHEN_STAFF" | "DELIVERY_AGENT" | "CUSTOMER";

/** The one place that decides where each role lives after signing in. */
export function homeForRole(role?: string | null): string {
  switch (role) {
    case "SYSTEM_ADMIN":
    case "ADMIN":
      return "/admin";
    case "KITCHEN_STAFF":
      return "/kitchen";
    case "DELIVERY_AGENT":
      return "/delivery";
    default:
      return "/";
  }
}

export function isStaffRole(role?: string | null): boolean {
  return !!role && role !== "CUSTOMER";
}

/** Prefixes of the staff-only areas, used to hide the customer chrome there. */
export const PORTAL_PREFIXES = ["/admin", "/kitchen", "/delivery"];

/**
 * Where to send a user right after login. Honors a same-site callbackUrl for customers,
 * but staff always land in their own portal (unless the callback is inside it).
 */
export function resolvePostLoginPath(role: string | null | undefined, callbackUrl?: string | null): string {
  const home = homeForRole(role);
  const safe =
    callbackUrl && callbackUrl.startsWith("/") && !callbackUrl.startsWith("//") ? callbackUrl : null;
  if (!safe) return home;
  if (!isStaffRole(role)) return safe;
  return safe.startsWith(home) ? safe : home;
}
