import { redirect } from "next/navigation";
import { auth } from "../auth";
import { homeForRole } from "./roles";

export const ADMIN_ROLES = ["ADMIN", "SYSTEM_ADMIN"];
export const KITCHEN_ROLES = ["KITCHEN_STAFF", "ADMIN", "SYSTEM_ADMIN"];
export const DELIVERY_ROLES = ["DELIVERY_AGENT", "ADMIN", "SYSTEM_ADMIN"];

/**
 * Call this FIRST in every staff page.tsx, before loading any data.
 *
 * Why the layout's guard (StaffShell) is not enough: Next.js renders a layout and its page in parallel and streams
 * the page's data to the browser even when the layout shows "Access Required" instead of {children}. A guard that
 * lives only in the layout hides the page visually but still sends its data (staff emails, customer orders…).
 */
export async function requirePageRole(allowed: string[], path: string) {
  const user = (await auth())?.user;
  if (!user?.role) redirect(`/login?callbackUrl=${encodeURIComponent(path)}`);
  if (!allowed.includes(user.role)) redirect(homeForRole(user.role));
  return user;
}
