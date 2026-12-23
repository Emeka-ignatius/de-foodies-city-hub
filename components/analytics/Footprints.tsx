"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { PORTAL_PREFIXES } from "@/lib/roles";
import { flushFootprints, footprint, setFootprints } from "@/lib/footprints";

const isPortal = (path: string) => PORTAL_PREFIXES.some((p) => path === p || path.startsWith(`${p}/`));

/** Which contact or social link was tapped, from its address */
function contactOf(href: string): string | null {
  if (/^(https:\/\/(wa\.me|api\.whatsapp\.com|chat\.whatsapp\.com)|whatsapp:)/i.test(href)) return "whatsapp";
  if (/^tel:/i.test(href)) return "phone";
  if (/^mailto:/i.test(href)) return "email";
  const social = href.match(/^https:\/\/(?:www\.)?(instagram|tiktok|facebook|x|twitter|youtube)\.com/i);
  return social ? social[1].toLowerCase().replace("twitter", "x") : null;
}

/**
 * Records customer visits for Admin → Marketing → Visitors: each page, and taps on WhatsApp, phone and social links.
 * Staff (anyone signed in with a staff role) and the staff screens are left out.
 */
export function Footprints({ role }: { role?: string | null }) {
  const pathname = usePathname();
  const staff = !!role && role !== "CUSTOMER";

  useEffect(() => {
    setFootprints({ off: staff, signedIn: !!role });
  }, [staff, role]);

  useEffect(() => {
    if (staff || isPortal(pathname)) return;
    footprint("page_view", { path: pathname });
  }, [pathname, staff]);

  useEffect(() => {
    if (staff) return;
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.("a[href]");
      const kind = a && contactOf(a.getAttribute("href") ?? "");
      if (kind && !isPortal(window.location.pathname)) footprint("contact_click", { label: kind, path: window.location.pathname });
    };
    const onHide = () => {
      if (document.visibilityState === "hidden") flushFootprints();
    };
    document.addEventListener("click", onClick, { capture: true });
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", flushFootprints);
    return () => {
      document.removeEventListener("click", onClick, { capture: true });
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", flushFootprints);
    };
  }, [staff]);

  return null;
}
