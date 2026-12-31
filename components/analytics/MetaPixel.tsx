"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import Script from "next/script";
import { META_PIXEL_ID, isPixelBlocked, metaTrack } from "@/lib/meta-pixel";
import { PORTAL_PREFIXES } from "@/lib/roles";

const isPortal = (path: string) => PORTAL_PREFIXES.some((p) => path.startsWith(p)) || isPixelBlocked(path);

/**
 * Loads the Meta Pixel on customer pages (never the admin, kitchen or rider screens, nor pages whose address carries a private token) and counts page views as the
 * customer moves around. Renders nothing until NEXT_PUBLIC_META_PIXEL_ID is set.
 */
export function MetaPixel() {
  const pathname = usePathname();
  const started = useRef(false);

  useEffect(() => {
    // The first page view is sent by the loader below; this counts the in-app moves after it.
    if (!started.current) {
      started.current = true;
      return;
    }
    if (META_PIXEL_ID && !isPortal(pathname)) metaTrack("PageView");
  }, [pathname]);

  // Next loads a script with an id only once, so leaving and returning to customer pages doesn't load it again.
  if (!META_PIXEL_ID || isPortal(pathname)) return null;

  return (
    <Script id="meta-pixel" strategy="afterInteractive">
      {`!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq.disablePushState=true;fbq('set','autoConfig',false,'${META_PIXEL_ID}');fbq('init','${META_PIXEL_ID}');fbq('track','PageView');`}
    </Script>
  );
}
