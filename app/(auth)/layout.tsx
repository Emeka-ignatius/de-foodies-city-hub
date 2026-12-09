import React from "react";
import Link from "next/link";
import Image from "next/image";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { homeForRole } from "@/lib/roles";
import type { Metadata } from "next";
import { NO_INDEX } from "@/lib/seo";

// Private area: keep it out of Google and AI search results.
export const metadata: Metadata = { robots: NO_INDEX };

export default async function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth();
  if (session?.user) redirect(homeForRole(session.user.role));

  return (
    <div
      className="min-h-screen text-[var(--brand-on-surface)] flex flex-col justify-center py-12 sm:px-6 lg:px-8 relative overflow-hidden"
      style={{ background: "var(--brand-bg)" }}>
      {/* Subtle Background Glow */}
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[350px] bg-[#F29F05]/15 rounded-full blur-[140px] pointer-events-none" />

      <div className="sm:mx-auto sm:w-full sm:max-w-md relative z-10 text-center">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-sm text-[var(--brand-on-surface-muted)] hover:text-[var(--brand-primary)] transition-colors mb-6 font-medium">
          <span>←</span> Back to City Hub
        </Link>
        <div className="theme-maroon mx-auto block w-fit rounded-2xl px-8 py-4 shadow-md">
          <Image
            src="/assets/de-foodies-logo-trimmed.png"
            alt="De-Foodies City Hub"
            width={320}
            height={145}
            priority
            className="h-16 w-auto"
          />
        </div>
        <p
          className="mt-4 text-sm"
          style={{ color: "var(--brand-on-surface-muted)" }}>
          Your portal to signature city flavors & live kitchen tracking.
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md relative z-10">
        <div
          className="border border-[var(--glass-border)] py-8 px-4 shadow-xl sm:rounded-2xl sm:px-10"
          style={{ background: "var(--brand-surface)" }}>
          {children}
        </div>
      </div>
    </div>
  );
}
