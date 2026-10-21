import React from "react";
import Link from "next/link";

export const ComingSoon: React.FC<{ title: string; blurb: string }> = ({ title, blurb }) => (
  <div className="min-h-[70vh] flex flex-col items-center justify-center px-4 text-center">
    <span
      className="text-xs font-bold uppercase tracking-widest px-3 py-1 rounded-full mb-4"
      style={{ background: "var(--brand-surface-high)", color: "var(--brand-primary)" }}
    >
      Coming soon
    </span>
    <h1 className="font-heading font-bold text-3xl sm:text-4xl mb-3" style={{ color: "var(--brand-on-surface)" }}>
      {title}
    </h1>
    <p className="text-sm max-w-md mb-8" style={{ color: "var(--brand-secondary-text)" }}>
      {blurb}
    </p>
    <Link
      href="/"
      className="h-12 px-6 rounded-xl font-bold text-sm inline-flex items-center transition-opacity hover:opacity-90"
      style={{ background: "var(--brand-primary)", color: "var(--brand-on-primary)" }}
    >
      Order from the menu
    </Link>
  </div>
);
