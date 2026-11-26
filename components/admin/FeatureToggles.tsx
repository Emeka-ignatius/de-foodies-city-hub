"use client";

import React, { useState } from "react";
import { setFeatureFlagAction } from "@/actions/features";

interface Flag {
  key: string;
  label: string;
  description: string;
  enabled: boolean;
}

export const FeatureToggles: React.FC<{ flags: Flag[] }> = ({ flags: initial }) => {
  const [flags, setFlags] = useState(initial);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const toggle = async (f: Flag) => {
    const next = !f.enabled;
    // Releasing a feature to the public deserves a second look.
    if (next && !window.confirm(`Make "${f.label}" live for all customers?`)) return;
    setBusy(f.key);
    setError(null);
    try {
      await setFeatureFlagAction(f.key, next);
      setFlags((prev) => prev.map((x) => (x.key === f.key ? { ...x, enabled: next } : x)));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update feature");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-4">
      {error && <p className="text-sm text-red-400">{error}</p>}
      {flags.map((f) => (
        <div key={f.key} className="rounded-2xl border border-neutral-800 bg-neutral-900/60 p-6 flex items-center justify-between gap-6">
          <div>
            <div className="flex items-center gap-3">
              <h3 className="text-lg font-bold text-white">{f.label}</h3>
              <span
                className={`px-2.5 py-1 rounded-full text-xs font-bold border ${
                  f.enabled
                    ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/30"
                    : "bg-[#CCC460]/10 text-[#CCC460] border-[#CCC460]/30"
                }`}
              >
                {f.enabled ? "Live" : "Coming soon"}
              </span>
            </div>
            <p className="mt-1 text-sm text-neutral-400 max-w-xl">{f.description}</p>
          </div>
          <button
            type="button"
            disabled={busy === f.key}
            onClick={() => toggle(f)}
            className={`shrink-0 px-5 py-2.5 rounded-xl text-sm font-extrabold disabled:opacity-50 ${
              f.enabled ? "bg-neutral-800 text-white hover:bg-neutral-700" : "bg-[#F29F05] text-[#2A0505] hover:bg-[#D98C00]"
            }`}
          >
            {f.enabled ? "Switch off" : "Release"}
          </button>
        </div>
      ))}
    </div>
  );
};
