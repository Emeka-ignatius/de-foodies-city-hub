import React from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { homeForRole } from "@/lib/roles";

export default async function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth();
  if (session?.user) redirect(homeForRole(session.user.role));

  return (
    <div
      className="min-h-screen text-white flex flex-col justify-center py-12 sm:px-6 lg:px-8 relative overflow-hidden"
      style={{ background: "#121212" }}
    >
      {/* Subtle Background Glow */}
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[350px] bg-[#D1B3FF]/15 rounded-full blur-[140px] pointer-events-none" />

      <div className="sm:mx-auto sm:w-full sm:max-w-md relative z-10 text-center">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-sm text-[var(--brand-on-surface-muted)] hover:text-[#D1B3FF] transition-colors mb-6 font-medium"
        >
          <span>←</span> Back to City Hub
        </Link>
        <h1
          className="text-3xl font-heading font-extrabold tracking-tight"
          style={{ color: "var(--brand-on-surface)" }}
        >
          De-Foodies <span className="text-[#D1B3FF]">City Hub</span>
        </h1>
        <p
          className="mt-2 text-sm"
          style={{ color: "var(--brand-on-surface-muted)" }}
        >
          Your portal to signature city flavors & live kitchen tracking.
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md relative z-10">
        <div
          className="glass backdrop-blur-xl border border-[var(--glass-border)] py-8 px-4 shadow-2xl sm:rounded-2xl sm:px-10"
          style={{ background: "rgba(18, 18, 18, 0.85)" }}
        >
          {children}
        </div>
      </div>
    </div>
  );
}
