/**
 * Meta (Facebook/Instagram) Pixel: tells Meta Ads which visits turned into carts and paid orders, so ads can be
 * measured and optimised. Does nothing until NEXT_PUBLIC_META_PIXEL_ID is set (Events Manager → your dataset's ID).
 *
 * Only the events below are sent, with dish IDs, names and naira amounts: never names, emails, phones or addresses.
 * Purchase uses the order number as its event ID, so a server-side copy (Conversions API) can be added later without
 * Meta counting the sale twice.
 */

type Fbq = (...args: unknown[]) => void;

declare global {
  interface Window {
    fbq?: Fbq;
  }
}

/** Digits only, so a pasted value with spaces can't break the script it's placed in. */
export const META_PIXEL_ID = (process.env.NEXT_PUBLIC_META_PIXEL_ID ?? "").replace(/\D/g, "");

/**
 * Pages whose address carries a private token (/orders?o=..&t=.., /reset-password?token=..). The pixel must never load
 * or fire there, or the token would be sent to Meta in the page URL.
 */
export const PIXEL_BLOCKED_PREFIXES = ["/orders", "/reset-password", "/set-password"];

export function isPixelBlocked(path: string): boolean {
  return PIXEL_BLOCKED_PREFIXES.some((p) => path === p || path.startsWith(`${p}/`));
}

export type MetaEvent = "PageView" | "ViewContent" | "AddToCart" | "InitiateCheckout" | "Purchase";

export interface MetaContent {
  id: string;
  quantity: number;
  item_price: number;
}

export function metaTrack(event: MetaEvent, params?: Record<string, unknown>, eventId?: string, tries = 0) {
  if (!META_PIXEL_ID || typeof window === "undefined") return;
  if (isPixelBlocked(window.location.pathname)) return;
  if (typeof window.fbq !== "function") {
    // The pixel loads just after the page, so an event from the first page can arrive first: wait up to ~5s for it.
    if (tries < 10) setTimeout(() => metaTrack(event, params, eventId, tries + 1), 500);
    return;
  }
  try {
    if (eventId) window.fbq("track", event, params ?? {}, { eventID: eventId });
    else if (params) window.fbq("track", event, params);
    else window.fbq("track", event);
  } catch {
    // Tracking must never break ordering.
  }
}

/** The fields Meta's commerce events expect, from cart-like lines. */
export function cartParams(lines: { menuItemId: string; title?: string; quantity: number; lineUnitPrice: number }[], value?: number) {
  const contents: MetaContent[] = lines.map((l) => ({ id: l.menuItemId, quantity: l.quantity, item_price: l.lineUnitPrice }));
  return {
    content_type: "product",
    content_ids: lines.map((l) => l.menuItemId),
    contents,
    num_items: lines.reduce((n, l) => n + l.quantity, 0),
    value: value ?? lines.reduce((n, l) => n + l.lineUnitPrice * l.quantity, 0),
    currency: "NGN",
  };
}
