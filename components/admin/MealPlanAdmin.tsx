"use client";

import React, { useState } from "react";
import {
  deleteTierAction,
  saveFrequencyAction,
  saveSettingsAction,
  saveTierAction,
  setMealPrepItemAction,
} from "@/actions/meal-plan-admin";
import { WEEKDAYS } from "@/lib/meal-plan-pricing";

type Tier = {
  id?: string;
  mealsPerWeek: number;
  pricePerMeal: number;
  isPopular: boolean;
  isPublished: boolean;
  sortOrder: number;
};
type Frequency = {
  cadence: "WEEKLY" | "BIWEEKLY" | "MONTHLY";
  label: string;
  description: string;
  discountPercent: number;
  weeksCovered: number;
  isPublished: boolean;
  sortOrder: number;
};
type Settings = { deliveryFee: number; deliveryWeekday: number; changeCutoffHours: number };

interface Props {
  tiers: Tier[];
  frequencies: Frequency[];
  settings: Settings;
  items: { id: string; title: string; isAvailable: boolean }[];
  selectedIds: string[];
}

const DEFAULT_FREQS: Frequency[] = [
  { cadence: "WEEKLY", label: "Weekly", description: "", discountPercent: 0, weeksCovered: 1, isPublished: false, sortOrder: 0 },
  { cadence: "BIWEEKLY", label: "Bi-Weekly", description: "", discountPercent: 0, weeksCovered: 2, isPublished: false, sortOrder: 1 },
  { cadence: "MONTHLY", label: "Monthly", description: "", discountPercent: 0, weeksCovered: 4, isPublished: false, sortOrder: 2 },
];

const field =
  "h-10 px-3 rounded-lg bg-neutral-950 border border-neutral-700 text-white text-sm focus:outline-none focus:border-[#D1B3FF]";
const card = "rounded-2xl border border-neutral-800 bg-neutral-900/60 p-6";
const btn = "px-4 py-2 rounded-lg bg-[#D1B3FF] text-[#121212] text-xs font-extrabold hover:bg-[#B388FF] disabled:opacity-50";

export const MealPlanAdmin: React.FC<Props> = (props) => {
  const [tiers, setTiers] = useState<Tier[]>(props.tiers);
  const [freqs, setFreqs] = useState<Frequency[]>(
    DEFAULT_FREQS.map((d) => props.frequencies.find((f) => f.cadence === d.cadence) ?? d)
  );
  const [settings, setSettings] = useState(props.settings);
  const [selected, setSelected] = useState(new Set(props.selectedIds));
  const [msg, setMsg] = useState<string | null>(null);

  const run = async (label: string, fn: () => Promise<unknown>) => {
    setMsg(null);
    try {
      await fn();
      setMsg(`${label} saved`);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Something went wrong");
    }
  };

  return (
    <div className="space-y-8">
      {msg && <p className="text-sm text-[#D1B3FF] font-semibold">{msg}</p>}

      {/* Tiers */}
      <section className={card}>
        <h2 className="text-lg font-extrabold text-white mb-1">Meals per week</h2>
        <p className="text-xs text-neutral-500 mb-4">Only published options appear to customers.</p>
        <div className="space-y-3">
          {tiers.map((t, i) => (
            <div key={t.id ?? `new-${i}`} className="flex flex-wrap items-center gap-3">
              <input
                type="number" min={1} className={`${field} w-24`} value={t.mealsPerWeek} aria-label="Meals per week"
                onChange={(e) => setTiers((p) => p.map((x, j) => (j === i ? { ...x, mealsPerWeek: +e.target.value } : x)))}
              />
              <span className="text-xs text-neutral-500">meals ×</span>
              <input
                type="number" min={0} className={`${field} w-32`} value={t.pricePerMeal} aria-label="Price per meal"
                onChange={(e) => setTiers((p) => p.map((x, j) => (j === i ? { ...x, pricePerMeal: +e.target.value } : x)))}
              />
              <span className="text-xs text-neutral-500">₦ each</span>
              <label className="text-xs text-neutral-300 flex items-center gap-1.5">
                <input type="checkbox" checked={t.isPopular} onChange={(e) => setTiers((p) => p.map((x, j) => (j === i ? { ...x, isPopular: e.target.checked } : x)))} /> Popular
              </label>
              <label className="text-xs text-neutral-300 flex items-center gap-1.5">
                <input type="checkbox" checked={t.isPublished} onChange={(e) => setTiers((p) => p.map((x, j) => (j === i ? { ...x, isPublished: e.target.checked } : x)))} /> Published
              </label>
              <button
                type="button" className={btn}
                onClick={() => run("Tier", async () => { await saveTierAction({ ...t, sortOrder: t.mealsPerWeek }); window.location.reload(); })}
              >
                Save
              </button>
              <button
                type="button" className="text-xs font-bold text-red-400 hover:underline"
                onClick={() => {
                  if (!t.id) return setTiers((p) => p.filter((_, j) => j !== i));
                  run("Tier removed", async () => { await deleteTierAction(t.id!); window.location.reload(); });
                }}
              >
                Remove
              </button>
            </div>
          ))}
        </div>
        <button
          type="button" className="mt-4 text-xs font-bold text-[#D1B3FF] hover:underline"
          onClick={() => setTiers((p) => [...p, { mealsPerWeek: 7, pricePerMeal: 0, isPopular: false, isPublished: false, sortOrder: 0 }])}
        >
          + Add option
        </button>
      </section>

      {/* Frequencies */}
      <section className={card}>
        <h2 className="text-lg font-extrabold text-white mb-1">Delivery schedule &amp; discounts</h2>
        <p className="text-xs text-neutral-500 mb-4">Discount is a real percentage off the plan price, shown to customers as &ldquo;Save X%&rdquo;.</p>
        <div className="space-y-4">
          {freqs.map((f, i) => (
            <div key={f.cadence} className="flex flex-wrap items-center gap-3">
              <span className="w-20 text-xs font-bold text-neutral-400">{f.cadence}</span>
              <input className={`${field} w-36`} value={f.label} aria-label="Label"
                onChange={(e) => setFreqs((p) => p.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} />
              <input className={`${field} w-72`} value={f.description} placeholder="Short description" aria-label="Description"
                onChange={(e) => setFreqs((p) => p.map((x, j) => (j === i ? { ...x, description: e.target.value } : x)))} />
              <input type="number" min={0} max={100} className={`${field} w-20`} value={f.discountPercent} aria-label="Discount percent"
                onChange={(e) => setFreqs((p) => p.map((x, j) => (j === i ? { ...x, discountPercent: +e.target.value } : x)))} />
              <span className="text-xs text-neutral-500">% off ·</span>
              <input type="number" min={1} max={12} className={`${field} w-16`} value={f.weeksCovered} aria-label="Weeks covered per delivery"
                onChange={(e) => setFreqs((p) => p.map((x, j) => (j === i ? { ...x, weeksCovered: +e.target.value } : x)))} />
              <span className="text-xs text-neutral-500">wk of meals / delivery</span>
              <label className="text-xs text-neutral-300 flex items-center gap-1.5">
                <input type="checkbox" checked={f.isPublished} onChange={(e) => setFreqs((p) => p.map((x, j) => (j === i ? { ...x, isPublished: e.target.checked } : x)))} /> Published
              </label>
              <button type="button" className={btn} onClick={() => run(f.label, () => saveFrequencyAction({ ...f, sortOrder: i }))}>
                Save
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Settings */}
      <section className={card}>
        <h2 className="text-lg font-extrabold text-white mb-4">Delivery settings</h2>
        <div className="flex flex-wrap items-end gap-4">
          <label className="text-xs text-neutral-400">
            Delivery fee (₦)
            <input type="number" min={0} className={`${field} block w-32 mt-1`} value={settings.deliveryFee}
              onChange={(e) => setSettings({ ...settings, deliveryFee: +e.target.value })} />
          </label>
          <label className="text-xs text-neutral-400">
            Delivery day
            <select className={`${field} block mt-1`} value={settings.deliveryWeekday}
              onChange={(e) => setSettings({ ...settings, deliveryWeekday: +e.target.value })}>
              {WEEKDAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}
            </select>
          </label>
          <label className="text-xs text-neutral-400">
            Change cutoff (hours before delivery)
            <input type="number" min={0} className={`${field} block w-32 mt-1`} value={settings.changeCutoffHours}
              onChange={(e) => setSettings({ ...settings, changeCutoffHours: +e.target.value })} />
          </label>
          <button type="button" className={btn} onClick={() => run("Settings", () => saveSettingsAction(settings))}>Save</button>
        </div>
      </section>

      {/* Menu items */}
      <section className={card}>
        <h2 className="text-lg font-extrabold text-white mb-1">Dishes available for meal plans</h2>
        <p className="text-xs text-neutral-500 mb-4">These appear in &ldquo;On the Menu Next Week&rdquo; and as choices when customers build a plan.</p>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {props.items.map((it) => (
            <label key={it.id} className="flex items-center gap-2 text-sm text-neutral-200">
              <input
                type="checkbox"
                checked={selected.has(it.id)}
                onChange={(e) => {
                  const on = e.target.checked;
                  setSelected((p) => { const n = new Set(p); if (on) n.add(it.id); else n.delete(it.id); return n; });
                  run(it.title, () => setMealPrepItemAction(it.id, on));
                }}
              />
              {it.title}
              {!it.isAvailable && <span className="text-[10px] text-neutral-500">(unavailable)</span>}
            </label>
          ))}
        </div>
      </section>
    </div>
  );
};
