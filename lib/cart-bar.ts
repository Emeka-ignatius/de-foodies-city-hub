/**
 * Pages where the floating cart bar (desktop) and the ticket peeking up from the bottom (phones) must not show:
 * they would sit on top of the buttons and form fields the visitor is trying to use (Sign up, Pay…).
 */
const NO_CART_BAR = ["/checkout", "/login", "/sign-up", "/forgot-password", "/reset-password"];

export function cartBarHidden(pathname: string | null | undefined): boolean {
  const p = pathname ?? "";
  return NO_CART_BAR.some((x) => p === x || p.startsWith(`${x}/`));
}
