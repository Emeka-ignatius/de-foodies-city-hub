"use client";

import React, { useState } from "react";
import { runBillingNowAction } from "@/actions/features";

/** System-admin tool to run the recurring billing job on demand (the daily cron does this automatically). */
export const RunBillingButton: React.FC = () => {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<string | null>(null);

  const run = async () => {
    setBusy(true);
    setResult(null);
    try {
      const s = await runBillingNowAction();
      setResult(
        `Orders created ${s.ordersCreated} · deliveries scheduled ${s.cyclesCreated} · charged ${s.charged} · failed ${s.failed} · awaiting confirmation ${s.pending} · skipped ${s.skipped}` +
          (s.errors.length ? ` · errors: ${s.errors.join("; ")}` : "")
      );
    } catch (e) {
      setResult(e instanceof Error ? e.message : "Billing run failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-2xl border border-neutral-800 bg-neutral-900/60 p-6">
      <h2 className="text-lg font-extrabold text-white mb-1">Recurring billing</h2>
      <p className="text-xs text-neutral-500 mb-4">
        Runs daily on its own. This charges deliveries past their cutoff and sends paid ones to the kitchen. Safe to run any time.
      </p>
      <button type="button" disabled={busy} onClick={run} className="px-4 py-2 rounded-lg bg-[#F29F05] text-[#2A0505] text-xs font-extrabold hover:bg-[#D98C00] disabled:opacity-50">
        {busy ? "Running…" : "Run billing now"}
      </button>
      {result && <p className="mt-3 text-xs text-neutral-300">{result}</p>}
    </div>
  );
};
