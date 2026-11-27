"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

export interface StaffNavLink {
  label: string;
  href: string;
}

const isCurrent = (pathname: string, href: string) => (href === "/admin" ? pathname === href : pathname === href || pathname.startsWith(`${href}/`));

/**
 * Portal links. The full row needs a wide screen (there are many of them), so phones, tablets and small laptops get
 * a hamburger button that opens the same links as a list under the header.
 */
export function StaffNav({ links, email }: { links: StaffNavLink[]; email?: string | null }) {
  const pathname = usePathname();
  // Remembering which page the menu was opened on closes it by itself after navigating.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === pathname;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpenOn(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpenOn(open ? null : pathname)}
        aria-expanded={open}
        aria-controls="staff-menu"
        aria-label={open ? "Close menu" : "Open menu"}
        className="xl:hidden order-first -ml-2 h-11 w-11 shrink-0 rounded-lg flex items-center justify-center text-neutral-200 hover:bg-white/5"
      >
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          {open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
        </svg>
      </button>

      <nav className="hidden xl:flex items-center gap-1 ml-2" aria-label="Portal">
        {links.map((l) => (
          <Link
            key={l.href}
            href={l.href}
            aria-current={isCurrent(pathname, l.href) ? "page" : undefined}
            className="px-2 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap text-neutral-400 hover:text-white hover:bg-white/5 aria-[current=page]:text-[#F29F05]"
          >
            {l.label}
          </Link>
        ))}
      </nav>

      {open && (
        <>
          <button type="button" aria-label="Close menu" tabIndex={-1} onClick={() => setOpenOn(null)} className="xl:hidden fixed inset-x-0 top-16 bottom-0 z-40 bg-black/60" />
          <nav id="staff-menu" aria-label="Portal" className="xl:hidden absolute inset-x-0 top-16 z-50 max-h-[calc(100dvh-4rem)] overflow-y-auto border-b border-neutral-800 bg-neutral-900 p-3">
            {links.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                onClick={() => setOpenOn(null)}
                aria-current={isCurrent(pathname, l.href) ? "page" : undefined}
                className="flex h-12 items-center rounded-xl px-4 text-sm font-bold text-neutral-300 hover:bg-white/5 aria-[current=page]:bg-[#F29F05] aria-[current=page]:text-[#2A0505]"
              >
                {l.label}
              </Link>
            ))}
            {email && <p className="mt-2 border-t border-neutral-800 px-4 pt-3 text-xs text-neutral-500 break-all">Signed in as {email}</p>}
          </nav>
        </>
      )}
    </>
  );
}
