"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  createTableAction,
  createTableRangeAction,
  deleteTableAction,
  freeTableAction,
  updateTableAction,
} from "@/actions/tables-admin";
import { unwrap, type ActionResult } from "@/lib/action-result";

export interface AdminTable {
  id: string;
  label: string;
  seats: number;
  isActive: boolean;
  occupiedBy: { id: string; orderNumber: string; status: string }[];
}

const field =
  "h-10 px-3 rounded-lg bg-neutral-950 border border-neutral-700 text-white text-sm focus:outline-none focus:border-[#F29F05]";
const card = "rounded-2xl border border-neutral-800 bg-neutral-900/60 p-6";
const btn =
  "px-4 py-2 rounded-lg bg-[#F29F05] text-[#2A0505] text-xs font-extrabold hover:bg-[#D98C00] disabled:opacity-50";

export const TablesAdmin: React.FC<{ branchId: string; tables: AdminTable[] }> = ({ branchId, tables }) => {
  const router = useRouter();
  const [rows, setRows] = useState(tables);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const [newLabel, setNewLabel] = useState("");
  const [newSeats, setNewSeats] = useState(4);
  const [prefix, setPrefix] = useState("Table");
  const [from, setFrom] = useState(1);
  const [to, setTo] = useState(10);
  const [rangeSeats, setRangeSeats] = useState(4);

  // Keep local edits in step with the server after every change.
  useEffect(() => setRows(tables), [tables]);

  const run = async <T,>(call: () => Promise<ActionResult<T>>, okText: (r: T) => string) => {
    setBusy(true);
    setMsg(null);
    try {
      const r = unwrap(await call());
      setMsg({ ok: true, text: okText(r) });
      router.refresh();
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : "Something went wrong" });
    } finally {
      setBusy(false);
    }
  };

  const edit = (id: string, change: Partial<AdminTable>) =>
    setRows((p) => p.map((r) => (r.id === id ? { ...r, ...change } : r)));

  return (
    <div className="space-y-6">
      {msg && <p className={`text-sm font-semibold ${msg.ok ? "text-[#F29F05]" : "text-red-400"}`}>{msg.text}</p>}

      <div className="grid md:grid-cols-2 gap-6">
        <section className={card}>
          <h2 className="text-lg font-extrabold text-white mb-3">Add a table</h2>
          <div className="flex flex-wrap items-end gap-3">
            <label className="text-xs text-neutral-400">
              Name
              <input className={`${field} block w-40 mt-1`} value={newLabel} placeholder="e.g. Table 7 or Patio 2" onChange={(e) => setNewLabel(e.target.value)} />
            </label>
            <label className="text-xs text-neutral-400">
              Seats
              <input type="number" min={1} max={50} className={`${field} block w-20 mt-1`} value={newSeats} onChange={(e) => setNewSeats(+e.target.value)} />
            </label>
            <button
              type="button"
              disabled={busy}
              className={btn}
              onClick={() => run(() => createTableAction(branchId, newLabel, newSeats), () => { setNewLabel(""); return `Added ${newLabel.trim()}`; })}
            >
              Add table
            </button>
          </div>
        </section>

        <section className={card}>
          <h2 className="text-lg font-extrabold text-white mb-3">Add several at once</h2>
          <div className="flex flex-wrap items-end gap-3">
            <label className="text-xs text-neutral-400">
              Name
              <input className={`${field} block w-28 mt-1`} value={prefix} onChange={(e) => setPrefix(e.target.value)} />
            </label>
            <label className="text-xs text-neutral-400">
              From
              <input type="number" min={0} className={`${field} block w-20 mt-1`} value={from} onChange={(e) => setFrom(+e.target.value)} />
            </label>
            <label className="text-xs text-neutral-400">
              To
              <input type="number" min={0} className={`${field} block w-20 mt-1`} value={to} onChange={(e) => setTo(+e.target.value)} />
            </label>
            <label className="text-xs text-neutral-400">
              Seats
              <input type="number" min={1} max={50} className={`${field} block w-20 mt-1`} value={rangeSeats} onChange={(e) => setRangeSeats(+e.target.value)} />
            </label>
            <button
              type="button"
              disabled={busy}
              className={btn}
              onClick={() =>
                run(
                  () => createTableRangeAction(branchId, prefix, from, to, rangeSeats),
                  (r) => `Added ${r.created} table${r.created === 1 ? "" : "s"}${r.skipped ? ` (${r.skipped} already existed)` : ""}`
                )
              }
            >
              Add tables
            </button>
          </div>
          <p className="mt-3 text-xs text-neutral-500">
            e.g. &ldquo;{prefix || "Table"}&rdquo; from {from} to {to} creates {prefix || "Table"} {from} … {prefix || "Table"} {to}.
          </p>
        </section>
      </div>

      <section className={card}>
        <h2 className="text-lg font-extrabold text-white mb-1">Tables ({rows.length})</h2>
        <p className="text-xs text-neutral-500 mb-4">
          Customers choosing Dine-in see the active tables and pick one. A table is &ldquo;in use&rdquo; from when an order is placed until the kitchen marks it served.
        </p>

        {rows.length === 0 ? (
          <p className="text-sm text-neutral-500">No tables yet. Customers can&apos;t choose Dine-in at this branch until you add some.</p>
        ) : (
          <ul className="divide-y divide-neutral-800">
            {rows.map((t) => {
              const inUse = t.occupiedBy.length > 0;
              return (
                <li key={t.id} className="py-3 flex flex-wrap items-center gap-3">
                  <input
                    className={`${field} w-40`}
                    value={t.label}
                    aria-label="Table name"
                    onChange={(e) => edit(t.id, { label: e.target.value })}
                    onBlur={() => {
                      const orig = tables.find((x) => x.id === t.id);
                      if (orig && orig.label !== t.label) run(() => updateTableAction(t.id, { label: t.label }), () => "Renamed");
                    }}
                  />
                  <input
                    type="number"
                    min={1}
                    max={50}
                    className={`${field} w-20`}
                    value={t.seats}
                    aria-label="Seats"
                    onChange={(e) => edit(t.id, { seats: +e.target.value })}
                    onBlur={() => {
                      const orig = tables.find((x) => x.id === t.id);
                      if (orig && orig.seats !== t.seats) run(() => updateTableAction(t.id, { seats: t.seats }), () => "Seats updated");
                    }}
                  />
                  <span className="text-xs text-neutral-500">seats</span>

                  <label className="flex items-center gap-2 text-xs text-neutral-300">
                    <input
                      type="checkbox"
                      checked={t.isActive}
                      onChange={(e) => {
                        edit(t.id, { isActive: e.target.checked });
                        run(() => updateTableAction(t.id, { isActive: e.target.checked }), () => (e.target.checked ? "Table is now available to customers" : "Table hidden from customers"));
                      }}
                    />
                    Available to customers
                  </label>

                  {inUse && (
                    <span className="text-xs font-bold text-[#CCC460]">
                      In use · {t.occupiedBy.map((o) => `#${o.orderNumber}`).join(", ")}
                    </span>
                  )}

                  <span className="ml-auto flex items-center gap-4">
                    {inUse && (
                      <button
                        type="button"
                        disabled={busy}
                        className="text-xs font-bold text-[#F29F05] hover:underline"
                        onClick={() => {
                          if (window.confirm(`Free ${t.label}? Its open order will be marked served.`)) {
                            run(() => freeTableAction(t.id), (r) => `${t.label} is free again (${r.freed} order${r.freed === 1 ? "" : "s"} closed)`);
                          }
                        }}
                      >
                        Free up
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busy}
                      className="text-xs font-bold text-red-400 hover:underline"
                      onClick={() => {
                        if (window.confirm(`Remove ${t.label}?`)) {
                          run(() => deleteTableAction(t.id), (r) => (r.deactivatedOnly ? `${t.label} has past orders, so it was hidden instead of deleted` : `Removed ${t.label}`));
                        }
                      }}
                    >
                      Remove
                    </button>
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
};
