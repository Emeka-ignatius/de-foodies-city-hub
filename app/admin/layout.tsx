import React from "react";
import { auth } from "../../auth";
import Link from "next/link";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth();
  const role = session?.user?.role;

  const isAuthorized =
    role === "SYSTEM_ADMIN" || role === "ADMIN" || role === "KITCHEN_STAFF";

  if (!isAuthorized) {
    return (
      <div className="min-h-screen bg-neutral-950 text-white flex flex-col items-center justify-center p-6 text-center">
        <div className="h-16 w-16 rounded-full bg-red-500/10 border border-red-500/30 text-red-400 flex items-center justify-center text-3xl font-black mb-4">
          🔒
        </div>
        <h1 className="text-2xl font-extrabold">Staff Portal Access Required</h1>
        <p className="mt-2 text-sm text-neutral-400 max-w-md">
          You must be signed in with an authorized account (SYSTEM_ADMIN, ADMIN, or KITCHEN_STAFF) to access the operational hub.
        </p>
        <div className="mt-6 flex items-center gap-4">
          <Link
            href="/"
            className="px-5 py-2.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-sm font-bold text-white transition-colors"
          >
            ← Back to Customer Menu
          </Link>
          <Link
            href="/api/auth/signin"
            className="px-5 py-2.5 rounded-xl bg-amber-400 text-neutral-950 hover:bg-amber-300 text-sm font-extrabold transition-colors"
          >
            Sign In with Staff Account
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-neutral-950 text-white">
      <header className="border-b border-neutral-800 bg-neutral-900/60 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="h-8 w-8 rounded-lg bg-amber-400 text-neutral-950 font-black flex items-center justify-center text-sm">
              DF
            </span>
            <span className="font-extrabold text-white text-base">
              Staff Portal <span className="text-amber-400">({role})</span>
            </span>
          </div>

          <div className="flex items-center gap-4">
            <Link
              href="/"
              className="text-xs font-bold text-neutral-400 hover:text-white transition-colors"
            >
              Customer View ↗
            </Link>
          </div>
        </div>
      </header>
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {children}
      </main>
    </div>
  );
}
