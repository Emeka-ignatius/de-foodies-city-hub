import React from "react";
import Link from "next/link";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-neutral-950 text-white flex flex-col justify-center py-12 sm:px-6 lg:px-8 relative overflow-hidden">
      {/* Subtle Background Glow */}
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[350px] bg-amber-500/10 rounded-full blur-[140px] pointer-events-none" />

      <div className="sm:mx-auto sm:w-full sm:max-w-md relative z-10 text-center">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-sm text-neutral-400 hover:text-amber-400 transition-colors mb-6 font-medium"
        >
          <span>←</span> Back to City Hub
        </Link>
        <h1 className="text-3xl font-black tracking-tight">
          De-Foodies <span className="text-amber-400">City Hub</span>
        </h1>
        <p className="mt-2 text-sm text-neutral-400">
          Your portal to signature city flavors & live kitchen tracking.
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md relative z-10">
        <div className="bg-neutral-900/80 backdrop-blur-xl border border-neutral-800/80 py-8 px-4 shadow-2xl sm:rounded-2xl sm:px-10">
          {children}
        </div>
      </div>
    </div>
  );
}
