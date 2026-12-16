import { PORTAL_PREFIXES } from "./roles";

/**
 * Last stop before a page view goes to Vercel Analytics. Drops the staff area, and everything after the ? except
 * campaign tags: guest tracking links, password resets and reward codes carry secrets there.
 */
export function cleanPageView<T extends { url: string }>(event: T): T | null {
  try {
    const url = new URL(event.url);
    if (PORTAL_PREFIXES.some((p) => url.pathname === p || url.pathname.startsWith(`${p}/`))) return null;
    for (const key of [...url.searchParams.keys()]) if (!key.startsWith("utm_")) url.searchParams.delete(key);
    url.hash = "";
    return { ...event, url: url.toString() };
  } catch {
    return null;
  }
}
