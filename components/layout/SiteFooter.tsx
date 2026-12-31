import React from "react";
import Link from "next/link";
import Image from "next/image";

// Real pages only: "#" placeholders are dead ends for visitors and for search crawlers.
const WHATSAPP = (process.env.NEXT_PUBLIC_WHATSAPP_NUMBER ?? "").replace(/\D/g, "");
const FOOTER_LINKS = [
  { label: "Menu", href: "/" },
  { label: "Made to order", href: "/soups" },
  { label: "Catering", href: "/catering" },
  { label: "FAQ", href: "/faq" },
  { label: "Meal Plans", href: "/subscriptions" },
  { label: "Track an order", href: "/orders" },
  { label: "Refer a friend", href: "/refer" },
  { label: "Contact", href: "/contact" },
  { label: "Privacy", href: "/privacy-policy" },
  { label: "Terms", href: "/terms" },
];

// Profile URLs come from env vars; a network with no URL set is hidden instead of linking to "#".
const SOCIAL_HREF: Record<string, string> = {
  Instagram: process.env.NEXT_PUBLIC_INSTAGRAM_URL ?? "",
  "Twitter / X": process.env.NEXT_PUBLIC_X_URL ?? "",
  Facebook: process.env.NEXT_PUBLIC_FACEBOOK_URL ?? "",
  WhatsApp: WHATSAPP ? `https://wa.me/${WHATSAPP}` : "",
};

const SOCIAL_LINKS = [
  {
    label: "Instagram",
    href: "#",
    icon: (
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true">
        <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
        <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
        <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
      </svg>
    ),
  },
  {
    label: "Twitter / X",
    href: "#",
    icon: (
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="currentColor"
        aria-hidden="true">
        <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-4.714-6.231-5.401 6.231H2.754l7.729-8.835L2.002 2.25H8.08l4.253 5.622 5.91-5.622Zm-1.161 17.52h1.833L7.084 4.126H5.117Z" />
      </svg>
    ),
  },
  {
    label: "Facebook",
    href: "#",
    icon: (
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="currentColor"
        aria-hidden="true">
        <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
      </svg>
    ),
  },
  {
    label: "WhatsApp",
    href: "#",
    icon: (
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="currentColor"
        aria-hidden="true">
        <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z" />
      </svg>
    ),
  },
] as const;

export const SiteFooter: React.FC = () => {
  return (
    <footer
      className="w-full theme-maroon"
      style={{ borderTop: "1px solid var(--glass-border)" }}
      aria-label="Site footer">
      <div className="max-w-7xl mx-auto px-5 lg:px-8 py-10">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-6">
          {/* Brand */}
          <div>
            <Image
              src="/assets/de-foodies-logo-trimmed.png"
              alt="De-Foodies City Hub"
              width={320}
              height={145}
              className="h-14 w-auto"
            />
            <p
              className="text-xs mt-1"
              style={{ color: "var(--brand-secondary-text)" }}>
              Authentic Nigerian Food, Delivered Fresh in Lagos.
            </p>
          </div>

          {/* Nav links */}
          <nav aria-label="Footer navigation">
            <ul className="flex flex-wrap gap-x-6 gap-y-2">
              {FOOTER_LINKS.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="text-sm transition-colors duration-200 hover:text-[var(--brand-primary)]"
                    style={{ color: "var(--brand-secondary-text)" }}>
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>

        {/* Bottom row */}
        <div
          className="mt-8 pt-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
          style={{ borderTop: "1px solid var(--glass-border)" }}>
          <p
            className="text-xs"
            style={{ color: "var(--brand-secondary-text)" }}>
            © {new Date().getFullYear()} De-Foodies City Hub. All rights
            reserved.
          </p>
          <div className="pt-4 text-center">
            <span className="text-[10px] tracking-wide text-slate-500/80">
              Powered by{" "}
              <a
                href="https://www.websync.com.ng"
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-slate-400 hover:text-amber-300 transition-colors">
                WebSync
              </a>
            </span>
          </div>
          {/* Social links */}
          <div className="flex items-center gap-3">
            {SOCIAL_LINKS.filter((social) => SOCIAL_HREF[social.label]).map((social) => (
              <Link
                key={social.label}
                href={SOCIAL_HREF[social.label]}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={social.label}
                className="
                  h-8 w-8 rounded-lg flex items-center justify-center
                  transition-colors duration-200
                  hover:text-[var(--brand-primary)] hover:bg-[var(--brand-surface-high)]
                "
                style={{ color: "var(--brand-secondary-text)" }}>
                {social.icon}
              </Link>
            ))}
          </div>
        </div>
      </div>
    </footer>
  );
};
