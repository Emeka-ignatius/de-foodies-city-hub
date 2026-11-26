import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { isComingSoonOn, shouldShowComingSoon } from "./lib/coming-soon";

/**
 * Coming-soon switch. Set COMING_SOON=true on the host to show only the coming-soon page to the public;
 * remove it (or set it to anything else) to launch the real site. No code change or redeploy of code needed.
 */
export function proxy(request: NextRequest) {
  if (!isComingSoonOn() || !shouldShowComingSoon(request.nextUrl.pathname)) return NextResponse.next();

  // Show the coming-soon page at the same URL (a visitor to /menu or /checkout still sees it).
  // The header tells the layout to leave out the site's nav, cart and footer.
  const headers = new Headers(request.headers);
  headers.set("x-coming-soon", "1");
  return NextResponse.rewrite(new URL("/coming-soon", request.url), { request: { headers } });
}

export const config = {
  // skip Next's own files and anything with a file extension (images, fonts, favicon…)
  matcher: ["/((?!_next/static|_next/image|favicon.ico|assets/|.*\\..*).*)"],
};
