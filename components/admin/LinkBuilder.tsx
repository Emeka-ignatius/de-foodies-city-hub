"use client";

import React, { useState } from "react";
import { toast } from "sonner";
import { taggedLink } from "@/lib/attribution";

/** Where a link will be posted → the tags its orders are counted under. */
const PLACES = [
  { label: "Instagram bio", source: "instagram", medium: "bio" },
  { label: "Instagram story or post", source: "instagram", medium: "social" },
  { label: "TikTok bio", source: "tiktok", medium: "bio" },
  { label: "WhatsApp status or message", source: "whatsapp", medium: "message" },
  { label: "Facebook post", source: "facebook", medium: "social" },
  { label: "X (Twitter) post", source: "twitter", medium: "social" },
  { label: "Google Business Profile", source: "google", medium: "gbp" },
  { label: "Email", source: "email", medium: "email" },
  { label: "Flyer or QR code", source: "flyer", medium: "print" },
];
const PAGES = [
  { label: "Menu (home page)", path: "/" },
  { label: "Made to order (soups, stews, chicken)", path: "/soups" },
  { label: "Catering", path: "/catering" },
];
const field = "mt-1 block h-10 w-full rounded-lg border border-neutral-700 bg-neutral-950 px-3 text-sm text-white focus:border-[#F29F05] focus:outline-none";

export function LinkBuilder({ site, codes }: { site: string; codes: string[] }) {
  const [place, setPlace] = useState(0);
  const [path, setPath] = useState("/");
  const [campaign, setCampaign] = useState("");
  const [code, setCode] = useState("");
  const link = taggedLink(site, { path, source: PLACES[place].source, medium: PLACES[place].medium, campaign, code: code || undefined });

  return (
    <section className="rounded-2xl border border-neutral-800 bg-neutral-900/60 p-6">
      <h2 className="text-lg font-extrabold text-white">Make a link to post</h2>
      <p className="mt-1 text-sm text-neutral-400">Use a link from here each time you post, so its orders show up in this report.</p>
      <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <label className="text-xs text-neutral-400">
          Where you&apos;ll post it
          <select className={field} value={place} onChange={(e) => setPlace(+e.target.value)}>
            {PLACES.map((p, i) => (
              <option key={p.label} value={i}>{p.label}</option>
            ))}
          </select>
        </label>
        <label className="text-xs text-neutral-400">
          Page it opens
          <select className={field} value={path} onChange={(e) => setPath(e.target.value)}>
            {PAGES.map((p) => (
              <option key={p.path} value={p.path}>{p.label}</option>
            ))}
          </select>
        </label>
        <label className="text-xs text-neutral-400">
          Campaign name (optional)
          <input className={field} value={campaign} maxLength={60} placeholder="e.g. december jollof" onChange={(e) => setCampaign(e.target.value)} />
        </label>
        <label className="text-xs text-neutral-400">
          Promo code to apply (optional)
          <select className={field} value={code} onChange={(e) => setCode(e.target.value)}>
            <option value="">None</option>
            {codes.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </label>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <code className="min-w-0 flex-1 break-all rounded-lg bg-neutral-950 px-3 py-2.5 text-xs text-neutral-200">{link}</code>
        <button
          type="button"
          onClick={() => navigator.clipboard.writeText(link).then(() => toast.success("Link copied"), () => toast.error("Couldn't copy. Select the link and copy it."))}
          className="h-10 rounded-lg bg-[#F29F05] px-4 text-xs font-extrabold text-[#2A0505] hover:bg-[#D98C00]"
        >
          Copy link
        </button>
      </div>
    </section>
  );
}
