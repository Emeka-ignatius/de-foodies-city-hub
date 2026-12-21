import React from "react";
import type { Metadata } from "next";
import { requirePageRole, ADMIN_ROLES } from "@/lib/page-guard";
import { getAdminPromos } from "@/lib/homepage-promos";
import { HomepagePromosAdmin } from "@/components/admin/HomepagePromosAdmin";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Promos & seasonal" };

export default async function PromosSeasonalPage() {
  await requirePageRole(ADMIN_ROLES, "/admin/promos"); // must run before any data loads (see lib/page-guard.ts)
  const data = await getAdminPromos().catch((err) => {
    console.error("[admin/promos] couldn't load:", err);
    return null;
  });
  if (!data) {
    return (
      <div className="rounded-2xl border border-red-900/60 bg-red-950/30 p-6 text-sm text-red-200">
        <h1 className="mb-2 text-xl font-black text-white">Promos &amp; seasonal</h1>
        <p>This page couldn&rsquo;t load. If it&rsquo;s new, the database may still need its update: run <code>npx prisma db push</code>.</p>
      </div>
    );
  }
  return <HomepagePromosAdmin data={data} />;
}
