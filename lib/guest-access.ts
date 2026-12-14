import { createHmac, timingSafeEqual } from "crypto";
import { signingSecret } from "./delivery-pricing";

/**
 * A guest has no account, so the link to their order carries a signature instead: HMAC of the order number with the
 * server secret. Only someone who was given the link (the browser that paid, or the confirmation email) can open that
 * one order. It cannot be worked out from the order number, and it opens nothing else.
 */
export function guestTrackingToken(orderNumber: string): string {
  return createHmac("sha256", signingSecret()).update(`guest-track.${orderNumber}`).digest("base64url").slice(0, 32);
}

export function verifyGuestTrackingToken(orderNumber: string, token: string | undefined | null): boolean {
  if (!orderNumber || typeof token !== "string" || token.length !== 32) return false;
  const expected = Buffer.from(guestTrackingToken(orderNumber));
  const given = Buffer.from(token);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/** The page that follows an order. Guests get the signed link; account holders just sign in. */
export function trackingPath(orderNumber: string, opts: { guest: boolean }): string {
  const base = `/orders?o=${encodeURIComponent(orderNumber)}`;
  return opts.guest ? `${base}&t=${guestTrackingToken(orderNumber)}` : base;
}
