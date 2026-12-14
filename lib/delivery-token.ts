/**
 * Browser-safe peek at a signed delivery token (the address search's result). Only reads the expiry, which the
 * server checks again for real (and verifies the signature) when the order is placed.
 */
export function tokenAlive(token: string | undefined | null, minLeftMs = 10 * 60 * 1000): boolean {
  if (!token) return false;
  try {
    const body = JSON.parse(atob(token.split(".")[0].replace(/-/g, "+").replace(/_/g, "/")));
    return typeof body.exp === "number" && body.exp - Date.now() > minLeftMs;
  } catch {
    return false;
  }
}
