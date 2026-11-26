"use client";

import React, { useMemo, useState } from "react";
import {
  setBranchAvailabilityAction,
  setBranchPriceAction,
  setSoldOutTodayAction,
} from "@/actions/menu-admin";
import type { BranchMenuRow } from "@/lib/menu-admin-service";
import { unwrap, type ActionResult } from "@/lib/action-result";

const naira = (n: number) => `₦${n.toLocaleString("en-NG", { maximumFractionDigits: 2 })}`;

interface Props {
  branchId: string;
  rows: BranchMenuRow[];
}

export const BranchMenuTable: React.FC<Props> = ({ branchId, rows: initial }) => {
  const [rows, setRows] = useState(initial);
  const [query, setQuery] = useState("");
  const [onlyIssues, setOnlyIssues] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<Set<string>>(new Set());
  // Price inputs are kept as text while typing so "1500." or an empty box doesn't fight the user.
  const [draft, setDraft] = useState<Record<string, string>>({});

  const patch = (id: string, change: Partial<BranchMenuRow>) =>
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...change } : r)));

  /** Optimistic update; rolls back and shows the reason if the server refuses. */
  const run = async (id: string, optimistic: Partial<BranchMenuRow>, call: () => Promise<ActionResult<unknown>>) => {
    const before = rows.find((r) => r.id === id)!;
    setError(null);
    patch(id, optimistic);
    setBusy((b) => new Set(b).add(id));
    try {
      unwrap(await call());
    } catch (e) {
      patch(id, before);
      setError(e instanceof Error ? e.message : "Could not save that change");
    } finally {
      setBusy((b) => {
        const n = new Set(b);
        n.delete(id);
        return n;
      });
    }
  };

  const savePrice = (row: BranchMenuRow) => {
    const text = (draft[row.id] ?? "").trim();
    setDraft((d) => {
      const n = { ...d };
      delete n[row.id];
      return n;
    });
    const value = text === "" ? null : Number(text.replace(/,/g, ""));
    if (value === row.override) return;
    if (value !== null && (!Number.isFinite(value) || value <= 0)) {
      setError("Enter a price above zero, or clear the box to use the base price.");
      return;
    }
    run(row.id, { override: value }, () => setBranchPriceAction(branchId, row.id, value));
  };

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter(
      (r) =>
        (!q || r.title.toLowerCase().includes(q) || r.category.toLowerCase().includes(q)) &&
        (!onlyIssues || r.soldOutToday || !r.availableAtBranch)
    );
  }, [rows, query, onlyIssues]);

  const soldOutCount = rows.filter((r) => r.soldOutToday).length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search dishes or categories"
          aria-label="Search dishes"
          className="h-10 w-full sm:w-72 px-3 rounded-lg bg-neutral-950 border border-neutral-700 text-white text-sm focus:outline-none focus:border-[#F29F05]"
        />
        <label className="flex items-center gap-2 text-xs text-neutral-300">
          <input type="checkbox" checked={onlyIssues} onChange={(e) => setOnlyIssues(e.target.checked)} />
          Only sold out / hidden
        </label>
        <span className="text-xs text-neutral-500 ml-auto">
          {soldOutCount} sold out today · {rows.length} dishes
        </span>
      </div>

      {error && <p className="text-sm text-red-400">{error}</p>}

      <div className="overflow-x-auto rounded-2xl border border-neutral-800">
        <table className="w-full text-sm">
          <thead className="bg-neutral-900 text-left text-xs uppercase tracking-wider text-neutral-500">
            <tr>
              <th className="px-4 py-3">Dish</th>
              <th className="px-4 py-3">Category</th>
              <th className="px-4 py-3 text-right">Base price</th>
              <th className="px-4 py-3">Branch price</th>
              <th className="px-4 py-3">On menu</th>
              <th className="px-4 py-3"> </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-800">
            {visible.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-neutral-500">
                  {rows.length === 0 ? "No dishes yet. A system admin adds them in the Shared Catalog." : "No dishes match."}
                </td>
              </tr>
            )}
            {visible.map((r) => {
              const hidden = !r.globallyAvailable;
              return (
                <tr key={r.id} className={r.soldOutToday || !r.availableAtBranch || hidden ? "bg-neutral-900/40" : ""}>
                  <td className="px-4 py-3 font-bold text-white">
                    {r.title}
                    {hidden && <span className="ml-2 text-[10px] font-bold text-[#CCC460]">HIDDEN EVERYWHERE</span>}
                    {r.soldOutToday && <span className="ml-2 text-[10px] font-bold text-red-400">SOLD OUT TODAY</span>}
                  </td>
                  <td className="px-4 py-3 text-neutral-400">{r.category}</td>
                  <td className="px-4 py-3 text-right tabular-nums text-neutral-300">{naira(r.basePrice)}</td>
                  <td className="px-4 py-3">
                    <input
                      inputMode="decimal"
                      aria-label={`Branch price for ${r.title}`}
                      placeholder={String(r.basePrice)}
                      value={draft[r.id] ?? (r.override !== null ? String(r.override) : "")}
                      onChange={(e) => setDraft((d) => ({ ...d, [r.id]: e.target.value }))}
                      onBlur={() => draft[r.id] !== undefined && savePrice(r)}
                      onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
                      className={`h-9 w-28 px-2 rounded-lg bg-neutral-950 border text-sm tabular-nums focus:outline-none focus:border-[#F29F05] ${
                        r.override !== null ? "border-[#F29F05] text-[#F29F05]" : "border-neutral-700 text-white"
                      }`}
                    />
                  </td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={r.availableAtBranch}
                      aria-label={`${r.title} on this branch's menu`}
                      disabled={busy.has(r.id)}
                      onClick={() =>
                        run(r.id, { availableAtBranch: !r.availableAtBranch }, () =>
                          setBranchAvailabilityAction(branchId, r.id, !r.availableAtBranch)
                        )
                      }
                      className={`h-6 w-11 rounded-full transition-colors relative disabled:opacity-50 ${
                        r.availableAtBranch ? "bg-[#F29F05]" : "bg-neutral-700"
                      }`}
                    >
                      <span
                        className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all ${
                          r.availableAtBranch ? "left-[22px]" : "left-0.5"
                        }`}
                      />
                    </button>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      disabled={busy.has(r.id)}
                      onClick={() =>
                        run(r.id, { soldOutToday: !r.soldOutToday }, () =>
                          setSoldOutTodayAction(branchId, r.id, !r.soldOutToday)
                        )
                      }
                      className={`px-3 py-1.5 rounded-lg text-xs font-extrabold disabled:opacity-50 ${
                        r.soldOutToday
                          ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"
                          : "bg-red-500/10 text-red-400 border border-red-500/30"
                      }`}
                    >
                      {r.soldOutToday ? "Back In Stock" : "Mark Sold Out Today"}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-neutral-500">
        Branch price replaces the base price at this branch only. Clear the box to go back to the base price. Sold out clears itself at midnight (Lagos time).
      </p>
    </div>
  );
};
