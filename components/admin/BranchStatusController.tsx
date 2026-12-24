"use client";

import React, { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { pauseBranchAction, resumeBranchAction, setBranchActiveAction } from "@/actions/kitchen";
import { whenText } from "@/lib/branch-hours";

export interface BranchStatusControllerProps {
  branchId: string;
  branchName: string;
  /** "Every day", "Sat & Sun, 10am–8pm" */
  hoursText: string;
  /** Switched on or off from the Branches page (off = no orders, and nothing here pauses it) */
  isActive: boolean;
  /** The pause in force right now, if any */
  pause: { mode: "LATER" | "STOP"; until: string | null; note: string } | null;
}

const LAGOS_MS = 3_600_000;

/** A date-box value ("2026-12-25T10:00") for a moment, written in Lagos time wherever the admin's browser is. */
const lagosInput = (d: Date) => new Date(d.getTime() + LAGOS_MS).toISOString().slice(0, 16);

function tomorrowAt(hour: number): string {
  const lagosNow = new Date(Date.now() + LAGOS_MS);
  lagosNow.setUTCDate(lagosNow.getUTCDate() + 1);
  lagosNow.setUTCHours(hour, 0, 0, 0);
  return lagosNow.toISOString().slice(0, 16);
}

export const BranchStatusController: React.FC<BranchStatusControllerProps> = ({ branchId, branchName, hoursText, isActive, pause }) => {
  const router = useRouter();
  const [busy, start] = useTransition();
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"LATER" | "STOP">("LATER");
  const [until, setUntil] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);

  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, after?: () => void) => {
    setError(null);
    start(async () => {
      const res = await fn();
      if (!res.ok) return setError(res.error ?? "That didn't work. Try again.");
      after?.();
      router.refresh();
    });
  };

  const startPause = () => {
    setUntil(until || tomorrowAt(10));
    setOpen(true);
  };

  const submit = () =>
    run(
      () => pauseBranchAction({ branchId, mode, until, note }),
      () => {
        setOpen(false);
        setNote("");
      }
    );

  const untilText = pause?.until ? whenText(new Date(pause.until)) : null;
  const chip = !isActive
    ? { text: "SWITCHED OFF", tone: "red" as const }
    : pause?.mode === "STOP"
      ? { text: "STOPPED · NO ORDERS", tone: "red" as const }
      : pause
        ? { text: "PAUSED · TAKING ORDERS FOR LATER", tone: "amber" as const }
        : { text: "OPEN & ACCEPTING ORDERS", tone: "green" as const };
  const tone = {
    green: "bg-emerald-500/10 text-emerald-400 border border-emerald-500/30",
    amber: "bg-amber-500/10 text-amber-300 border border-amber-500/30",
    red: "bg-red-500/10 text-red-400 border border-red-500/30",
  }[chip.tone];
  const dot = { green: "bg-emerald-400 animate-pulse", amber: "bg-amber-400", red: "bg-red-500" }[chip.tone];

  return (
    <div className="rounded-2xl border border-neutral-800 bg-neutral-900/60 p-6 shadow-xl" data-testid={`branch-${branchId}`}>
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-lg font-bold text-white">{branchName}</h3>
            <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold ${tone}`}>
              <span className={`h-2 w-2 rounded-full ${dot}`} />
              {chip.text}
            </span>
          </div>
          <p className="mt-1 text-sm text-neutral-400">Cooks {hoursText}</p>

          {pause && (
            <p className="mt-2 text-sm text-neutral-300">
              {pause.mode === "LATER"
                ? `Customers can still order. We'll cook it ${untilText}.`
                : untilText
                  ? `Customers see "back ${untilText}". It reopens by itself then.`
                  : "Customers see that you're not taking orders. It stays this way until you resume it."}
              {pause.note && <span className="block text-neutral-400">&ldquo;{pause.note}&rdquo;</span>}
            </p>
          )}
          {!isActive && <p className="mt-2 text-sm text-neutral-400">Switched off from the Branches page: no orders at all.</p>}
        </div>

        <div className="shrink-0">
          {!isActive ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => run(async () => ({ ok: true, ...(await setBranchActiveAction(branchId, true)) }))}
              className="px-6 py-3 rounded-xl font-extrabold text-sm bg-emerald-500 text-neutral-950 hover:bg-emerald-400 shadow-md">
              {busy ? "Updating…" : "▶️ Switch on"}
            </button>
          ) : pause ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => run(() => resumeBranchAction(branchId))}
              className="px-6 py-3 rounded-xl font-extrabold text-sm bg-emerald-500 text-neutral-950 hover:bg-emerald-400 shadow-md">
              {busy ? "Updating…" : "▶️ Resume now"}
            </button>
          ) : (
            !open && (
              <button
                type="button"
                onClick={startPause}
                className="px-6 py-3 rounded-xl font-extrabold text-sm bg-red-500/10 border border-red-500/40 text-red-400 hover:bg-red-500/20 shadow-md">
                ⏸ Pause this branch…
              </button>
            )
          )}
        </div>
      </div>

      {open && isActive && !pause && (
        <div className="mt-5 space-y-4 rounded-xl border border-neutral-800 bg-neutral-950/60 p-4">
          <fieldset className="space-y-2">
            <legend className="text-xs font-bold uppercase tracking-wider text-neutral-500">While paused</legend>
            <label className="flex items-start gap-3 rounded-lg border border-neutral-800 p-3 cursor-pointer has-[:checked]:border-[#F29F05]/60">
              <input type="radio" name={`mode-${branchId}`} checked={mode === "LATER"} onChange={() => setMode("LATER")} className="mt-1" />
              <span className="text-sm">
                <span className="font-bold text-white">Keep taking orders for later (recommended)</span>
                <span className="block text-neutral-400">Customers can order and pay now. We cook it when you&apos;re back.</span>
              </span>
            </label>
            <label className="flex items-start gap-3 rounded-lg border border-neutral-800 p-3 cursor-pointer has-[:checked]:border-[#F29F05]/60">
              <input type="radio" name={`mode-${branchId}`} checked={mode === "STOP"} onChange={() => setMode("STOP")} className="mt-1" />
              <span className="text-sm">
                <span className="font-bold text-white">Stop all orders</span>
                <span className="block text-neutral-400">Customers can look at the menu but can&apos;t order.</span>
              </span>
            </label>
          </fieldset>

          <div>
            <label htmlFor={`until-${branchId}`} className="text-xs font-bold uppercase tracking-wider text-neutral-500">
              {mode === "LATER" ? "Back at (Lagos time)" : "Back at (Lagos time, optional)"}
            </label>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <input
                id={`until-${branchId}`}
                type="datetime-local"
                value={until}
                min={lagosInput(new Date())}
                onChange={(e) => setUntil(e.target.value)}
                className="rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm text-white"
              />
              <button type="button" onClick={() => setUntil(tomorrowAt(10))} className="rounded-full border border-neutral-700 px-3 py-1.5 text-xs font-bold text-neutral-300 hover:bg-neutral-800">
                Tomorrow 10am
              </button>
              <button type="button" onClick={() => setUntil(lagosInput(new Date(Date.now() + 3 * 3_600_000)))} className="rounded-full border border-neutral-700 px-3 py-1.5 text-xs font-bold text-neutral-300 hover:bg-neutral-800">
                In 3 hours
              </button>
              {mode === "STOP" && until && (
                <button type="button" onClick={() => setUntil("")} className="text-xs font-bold text-neutral-400 hover:text-white">
                  Clear (until I resume)
                </button>
              )}
            </div>
            <p className="mt-1 text-xs text-neutral-500">It reopens by itself at this time. You don&apos;t have to come back and switch it on.</p>
          </div>

          <div>
            <label htmlFor={`note-${branchId}`} className="text-xs font-bold uppercase tracking-wider text-neutral-500">
              Note for customers (optional)
            </label>
            <input
              id={`note-${branchId}`}
              value={note}
              maxLength={140}
              onChange={(e) => setNote(e.target.value)}
              placeholder="We're resting today."
              className="mt-1 w-full rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm text-white placeholder:text-neutral-600"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button type="button" disabled={busy} onClick={submit} className="px-5 py-2.5 rounded-xl font-extrabold text-sm bg-[#F29F05] text-neutral-950 hover:opacity-90">
              {busy ? "Pausing…" : "Pause now"}
            </button>
            <button type="button" disabled={busy} onClick={() => setOpen(false)} className="text-sm font-bold text-neutral-400 hover:text-white">
              Cancel
            </button>
          </div>
        </div>
      )}

      {error && (
        <p role="alert" className="mt-3 text-sm font-bold text-red-400">
          {error}
        </p>
      )}
    </div>
  );
};
