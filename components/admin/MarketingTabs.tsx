"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { label: "Where orders come from", href: "/admin/marketing" },
  { label: "Visitors", href: "/admin/marketing/visitors" },
  { label: "Promo codes", href: "/admin/marketing/promos" },
  { label: "Referrals", href: "/admin/marketing/referrals" },
];

export function MarketingTabs() {
  const pathname = usePathname();
  return (
    <nav className="flex flex-wrap gap-2" aria-label="Marketing">
      {TABS.map((t) => (
        <Link
          key={t.href}
          href={t.href}
          aria-current={pathname === t.href ? "page" : undefined}
          className="rounded-lg bg-neutral-800 px-3 py-2 text-xs font-bold text-neutral-300 hover:bg-neutral-700 aria-[current=page]:bg-[#F29F05] aria-[current=page]:text-[#2A0505]"
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
