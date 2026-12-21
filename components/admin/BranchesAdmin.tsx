"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { findBranchOnMapAction, saveBranchAction } from "@/actions/branches-admin";
import { unwrap } from "@/lib/action-result";
import { DAY_SHORT } from "@/lib/branch-hours";
import type { BranchAdminRow } from "@/lib/branch-admin-service";

const field = "h-10 px-3 rounded-lg bg-neutral-950 border border-neutral-700 text-white text-sm focus:outline-none focus:border-[#F29F05]";
const card = "rounded-2xl border border-neutral-800 bg-neutral-900/60 p-6";
const btn = "px-4 py-2 rounded-lg bg-[#F29F05] text-[#2A0505] text-xs font-extrabold hover:bg-[#D98C00] disabled:opacity-50";
const ghost = "px-4 py-2 rounded-lg bg-neutral-800 text-neutral-200 text-xs font-bold hover:bg-neutral-700 disabled:opacity-50";
/** Monday first, the way people read a week */
const WEEK = [1, 2, 3, 4, 5, 6, 0];

interface Draft {
  name: string;
  address: string;
  phone: string;
  latitude: number | null;
  longitude: number | null;
  /** Where Google put the pin, shown so the admin can check it */
  pinLabel: string;
  openDays: number[];
  allDay: boolean;
  opensAt: string;
  closesAt: string;
  isActive: boolean;
}

const fromRow = (b: BranchAdminRow): Draft => ({
  name: b.name,
  address: b.address,
  phone: b.phone,
  latitude: b.latitude,
  longitude: b.longitude,
  pinLabel: "",
  openDays: b.openDays,
  allDay: !b.opensAt && !b.closesAt,
  opensAt: b.opensAt || "10:00",
  closesAt: b.closesAt || "20:00",
  isActive: b.isActive,
});

const EMPTY: Draft = { name: "", address: "", phone: "", latitude: null, longitude: null, pinLabel: "", openDays: [6, 0], allDay: false, opensAt: "10:00", closesAt: "20:00", isActive: true };

const mapLink = (lat: number, lng: number) => `https://www.google.com/maps?q=${lat},${lng}`;

function BranchForm({ id, initial, onDone }: { id: string | null; initial: Draft; onDone: () => void }) {
  const router = useRouter();
  const [d, setD] = useState<Draft>(initial);
  const [busy, setBusy] = useState<"save" | "map" | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [options, setOptions] = useState<{ label: string; lat: number; lng: number }[] | null>(null);
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => ({ ...x, [k]: v }));

  const findOnMap = async () => {
    setBusy("map");
    setMsg(null);
    setOptions(null);
    try {
      const found = unwrap(await findBranchOnMapAction(d.address));
      if (found.length === 1) setD((x) => ({ ...x, latitude: found[0].lat, longitude: found[0].lng, pinLabel: found[0].label }));
      else setOptions(found);
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : "Couldn't search the map." });
    } finally {
      setBusy(null);
    }
  };

  const save = async () => {
    setBusy("save");
    setMsg(null);
    try {
      unwrap(
        await saveBranchAction(id, {
          name: d.name,
          address: d.address,
          phone: d.phone,
          latitude: d.latitude,
          longitude: d.longitude,
          openDays: d.openDays,
          opensAt: d.allDay ? "" : d.opensAt,
          closesAt: d.allDay ? "" : d.closesAt,
          isActive: d.isActive,
        })
      );
      router.refresh();
      onDone();
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : "Couldn't save the branch." });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3">
        <label className="text-xs text-neutral-400">
          Name
          <input className={`${field} block w-48 mt-1`} value={d.name} onChange={(e) => set("name", e.target.value)} placeholder="Festac" maxLength={60} />
        </label>
        <label className="text-xs text-neutral-400">
          Kitchen phone (riders call this)
          <input className={`${field} block w-48 mt-1`} value={d.phone} onChange={(e) => set("phone", e.target.value)} placeholder="0803 123 4567" maxLength={25} />
        </label>
      </div>

      <div>
        <label className="text-xs text-neutral-400 block">
          Address
          <span className="mt-1 flex flex-wrap gap-2">
            <input
              className={`${field} min-w-0 flex-1 basis-72`}
              value={d.address}
              onChange={(e) => setD((x) => ({ ...x, address: e.target.value, latitude: null, longitude: null, pinLabel: "" }))}
              placeholder="21 Road, 2nd Avenue, Festac Town, Lagos"
              maxLength={200}
            />
            <button type="button" className={ghost} disabled={busy !== null} onClick={findOnMap}>
              {busy === "map" ? "Searching…" : "Find on map"}
            </button>
          </span>
        </label>
        {options && (
          <ul className="mt-2 space-y-1">
            <li className="text-xs font-bold text-neutral-400">Which one is it?</li>
            {options.map((o) => (
              <li key={`${o.lat},${o.lng}`}>
                <button
                  type="button"
                  className="text-left text-xs text-white underline-offset-2 hover:underline"
                  onClick={() => {
                    setD((x) => ({ ...x, latitude: o.lat, longitude: o.lng, pinLabel: o.label }));
                    setOptions(null);
                  }}>
                  {o.label}
                </button>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-1 text-xs text-neutral-500">
          {d.latitude != null && d.longitude != null ? (
            <>
              📍 {d.pinLabel || "Pinned"} ·{" "}
              <a href={mapLink(d.latitude, d.longitude)} target="_blank" rel="noopener noreferrer" className="font-bold text-[#F29F05] hover:underline">
                Check the pin on Google Maps
              </a>
            </>
          ) : (
            "Not on the map yet. Press Find on map so delivery distances and rider pickups are right."
          )}
        </p>
      </div>

      <fieldset>
        <legend className="text-xs text-neutral-400 mb-1">Days it cooks</legend>
        <div className="flex flex-wrap gap-1.5">
          {WEEK.map((day) => {
            const on = d.openDays.includes(day);
            return (
              <button
                key={day}
                type="button"
                aria-pressed={on}
                onClick={() => set("openDays", on ? d.openDays.filter((x) => x !== day) : [...d.openDays, day])}
                className={`h-9 w-12 rounded-lg text-xs font-extrabold ${on ? "bg-[#F29F05] text-[#2A0505]" : "bg-neutral-800 text-neutral-400 hover:bg-neutral-700"}`}>
                {DAY_SHORT[day]}
              </button>
            );
          })}
          <button type="button" className="ml-2 text-xs font-bold text-neutral-400 hover:text-white" onClick={() => set("openDays", [0, 1, 2, 3, 4, 5, 6])}>
            Every day
          </button>
          <button type="button" className="text-xs font-bold text-neutral-400 hover:text-white" onClick={() => set("openDays", [6, 0])}>
            Weekends
          </button>
        </div>
      </fieldset>

      <div className="flex flex-wrap items-end gap-3">
        <label className="flex items-center gap-2 text-xs text-neutral-300 h-10">
          <input type="checkbox" checked={d.allDay} onChange={(e) => set("allDay", e.target.checked)} />
          All day
        </label>
        {!d.allDay && (
          <>
            <label className="text-xs text-neutral-400">
              Opens
              <input type="time" className={`${field} block w-32 mt-1`} value={d.opensAt} onChange={(e) => set("opensAt", e.target.value)} />
            </label>
            <label className="text-xs text-neutral-400">
              Last orders
              <input type="time" className={`${field} block w-32 mt-1`} value={d.closesAt} onChange={(e) => set("closesAt", e.target.value)} />
            </label>
          </>
        )}
        <label className="flex items-center gap-2 text-xs text-neutral-300 h-10">
          <input type="checkbox" checked={d.isActive} onChange={(e) => set("isActive", e.target.checked)} />
          Taking orders
        </label>
      </div>

      {msg && <p className={`text-sm font-semibold ${msg.ok ? "text-[#F29F05]" : "text-red-400"}`}>{msg.text}</p>}
      <div className="flex gap-2">
        <button type="button" className={btn} disabled={busy !== null} onClick={save}>
          {busy === "save" ? "Saving…" : id ? "Save changes" : "Add branch"}
        </button>
        <button type="button" className={ghost} disabled={busy !== null} onClick={onDone}>
          Cancel
        </button>
      </div>
    </div>
  );
}

export function BranchesAdmin({ branches }: { branches: BranchAdminRow[] }) {
  const [editing, setEditing] = useState<string | "new" | null>(null);

  return (
    <div className="space-y-6">
      {branches.map((b) => (
        <section key={b.id} className={card}>
          {editing === b.id ? (
            <>
              <h2 className="text-lg font-extrabold text-white mb-4">Edit {b.name}</h2>
              <BranchForm id={b.id} initial={fromRow(b)} onDone={() => setEditing(null)} />
            </>
          ) : (
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0">
                <h2 className="text-lg font-extrabold text-white">
                  {b.name}
                  {b.isMain && <span className="ml-2 align-middle text-[10px] font-bold text-neutral-500">MAIN</span>}
                </h2>
                <p className="text-sm text-neutral-400">{b.address}</p>
                <p className="mt-2 text-sm text-white">
                  {b.hoursText}{" "}
                  <span className={`ml-2 rounded-full px-2 py-0.5 text-[11px] font-bold ${b.status === "Open now" ? "bg-emerald-500/20 text-emerald-300" : "bg-neutral-800 text-neutral-400"}`}>{b.status}</span>
                </p>
                <p className="mt-1 text-xs text-neutral-500">
                  {b.latitude != null && b.longitude != null ? (
                    <a href={mapLink(b.latitude, b.longitude)} target="_blank" rel="noopener noreferrer" className="hover:underline">
                      📍 On the map
                    </a>
                  ) : (
                    <span className="text-[#CCC460]">Not pinned on the map yet{b.isMain ? " (uses KITCHEN_LOCATION if set)" : ""}</span>
                  )}
                  {" · "}
                  {b.phone || "No phone"}
                  {" · "}
                  {b.staffCount} team member{b.staffCount === 1 ? "" : "s"} linked
                </p>
              </div>
              <button type="button" className={ghost} onClick={() => setEditing(b.id)} disabled={editing !== null}>
                Edit
              </button>
            </div>
          )}
        </section>
      ))}

      <section className={card}>
        {editing === "new" ? (
          <>
            <h2 className="text-lg font-extrabold text-white mb-4">Add a branch</h2>
            <BranchForm id={null} initial={EMPTY} onDone={() => setEditing(null)} />
          </>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-neutral-400">Opening another kitchen? Add it here, then link its team on the Team page.</p>
            <button type="button" className={btn} onClick={() => setEditing("new")} disabled={editing !== null}>
              Add a branch
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
