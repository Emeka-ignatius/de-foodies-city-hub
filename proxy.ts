import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { isComingSoonOn, isStandalonePage, shouldShowComingSoon } from "./lib/coming-soon";

/**
 * Coming-soon switch. Set COMING_SOON=true on the host to show only the coming-soon page to the public;
 * remove it (or set it to anything else) to launch the real site. No code change or redeploy of code needed.
 */
/** Staff areas. Each page also checks the role itself (lib/page-guard.ts); this is the outer fence. */
const STAFF_AREAS = /^\/(admin|kitchen|delivery)(\/|$)/;
const SESSION_COOKIES = ["authjs.session-token", "__Secure-authjs.session-token"];

export function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;

  // Nobody without a session gets anywhere near a staff page's code or data. (Role is checked by the page.)
  if (STAFF_AREAS.test(path) && !SESSION_COOKIES.some((c) => request.cookies.has(c) || request.cookies.has(`${c}.0`))) {
    const login = new URL("/login", request.url);
    login.searchParams.set("callbackUrl", path);
    return NextResponse.redirect(login);
  }
  // x-coming-soon is an internal signal from this proxy to the layout. A visitor must never be able to set it,
  // so whatever they sent is dropped and only this proxy decides.
  const headers = new Headers(request.headers);
  headers.delete("x-coming-soon");

  if (!isComingSoonOn() || (!isStandalonePage(path) && !shouldShowComingSoon(path))) {
    return NextResponse.next({ request: { headers } });
  }

  headers.set("x-coming-soon", "1");

  // /soups and /catering stay live, but without the navbar and cart (the shop itself isn't open yet).
  if (isStandalonePage(path)) return NextResponse.next({ request: { headers } });

  // Show the coming-soon page at the same URL (a visitor to /menu or /checkout still sees it).
  // The header tells the layout to leave out the site's nav, cart and footer.
  return NextResponse.rewrite(new URL("/coming-soon", request.url), { request: { headers } });
}

export const config = {
  // skip Next's own files, Vercel's analytics and anything with a file extension (images, fonts, favicon…)
  matcher: ["/((?!_vercel/|_next/static|_next/image|favicon.ico|assets/|.*\\..*).*)"],
};
