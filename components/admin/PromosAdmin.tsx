"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { createPromoAction, deletePromoAction, setPromoActiveAction, updatePromoAction } from "@/actions/marketing";
import { unwrap, type ActionResult } from "@/lib/action-result";
import { describeTerms } from "@/lib/promo-terms";
import type { AdminPromo } from "@/lib/promo-service";

const field = "mt-1 block h-10 w-full rounded-lg border border-neutral-700 bg-neutral-950 px-3 text-sm text-white focus:border-[#F29F05] focus:outline-none disabled:opacity-60";
const label = "text-xs text-neutral-400";
const card = "rounded-2xl border border-neutral-800 bg-neutral-900/60 p-6";
const naira = (n: number) => `₦${Math.round(n).toLocaleString("en-NG")}`;
const day = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" });

const EMPTY = { code: "", note: "", discountType: "PERCENT" as "PERCENT" | "FIXED", value: "", maxDiscount: "", minOrder: "", startsOn: "", endsOn: "", maxUses: "", perCustomer: "1", firstOrderOnly: false };
type Form = typeof EMPTY;

const toForm = (p: AdminPromo): Form => {
  const s = (n: number | null) => (n == null ? "" : String(n));
  return {
    code: p.code, note: p.note, discountType: p.discountType, value: String(p.value), maxDiscount: s(p.maxDiscount), minOrder: s(p.minOrder),
    startsOn: p.startsOn ?? "", endsOn: p.endsOn ?? "", maxUses: s(p.maxUses), perCustomer: s(p.perCustomer), firstOrderOnly: p.firstOrderOnly,
  };
};
/** "5,000" → 5000; empty → null (no limit). Anything else becomes NaN, which the server answers with a clear message. */
const number = (v: string) => (v.trim() === "" ? null : Number(v.replace(/[,₦\s]/g, "")));
const toInput = (f: Form) => ({
  code: f.code,
  note: f.note,
  discountType: f.discountType,
  value: number(f.value) ?? NaN,
  maxDiscount: f.discountType === "PERCENT" ? number(f.maxDiscount) : null,
  minOrder: number(f.minOrder),
  startsOn: f.startsOn || null,
  endsOn: f.endsOn || null,
  maxUses: number(f.maxUses),
  perCustomer: number(f.perCustomer),
  firstOrderOnly: f.firstOrderOnly,
});

const STATE_STYLE: Record<AdminPromo["state"], string> = {
  live: "bg-emerald-500/15 text-emerald-300",
  scheduled: "bg-sky-500/15 text-sky-300",
  paused: "bg-neutral-700 text-neutral-300",
  ended: "bg-neutral-700 text-neutral-300",
  "used up": "bg-[#F29F05]/15 text-[#F29F05]",
};

export function PromosAdmin({ promos }: { promos: AdminPromo[] }) {
  const router = useRouter();
  const [form, setForm] = useState<Form>(EMPTY);
  /** null = closed, "new", or the id of the code being changed */
  const [editing, setEditing] = useState<string | null>(promos.length === 0 ? "new" : null);
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }));

  const run = async <T,>(call: () => Promise<ActionResult<T>>, done: string) => {
    setBusy(true);
    try {
      unwrap(await call());
      toast.success(done);
      router.refresh();
      return true;
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Something went wrong");
      return false;
    } finally {
      setBusy(false);
    }
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const input = toInput(form);
    const code = form.code.toUpperCase().replace(/\s+/g, "");
    const ok = editing === "new" ? await run(() => createPromoAction(input), `${code} is ready to share`) : await run(() => updatePromoAction(editing!, input), `${code} saved`);
    if (ok) {
      setEditing(null);
      setForm(EMPTY);
    }
  };

  const preview = number(form.value) ? describeTerms({ discountType: form.discountType, value: number(form.value)!, maxDiscount: form.discountType === "PERCENT" ? number(form.maxDiscount) : null, minOrder: number(form.minOrder) }) : null;

  return (
    <div className="space-y-6">
      {editing === null ? (
        <button type="button" onClick={() => { setForm(EMPTY); setEditing("new"); }} className="h-11 rounded-lg bg-[#F29F05] px-5 text-sm font-extrabold text-[#2A0505] hover:bg-[#D98C00]">
          Create a code
        </button>
      ) : (
        <form onSubmit={save} className={card}>
          <h2 className="mb-4 text-lg font-extrabold text-white">{editing === "new" ? "New code" : `Change ${form.code}`}</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <label className={label}>
              Code
              <input required className={`${field} uppercase`} value={form.code} disabled={editing !== "new"} maxLength={24} placeholder="JOLLOF10" onChange={(e) => set("code", e.target.value)} />
            </label>
            <label className={label}>
              Type
              <select className={field} value={form.discountType} onChange={(e) => set("discountType", e.target.value as Form["discountType"])}>
                <option value="PERCENT">Percentage off</option>
                <option value="FIXED">Naira off</option>
              </select>
            </label>
            <label className={label}>
              {form.discountType === "PERCENT" ? "Percent off" : "Naira off"}
              <input required inputMode="numeric" className={field} value={form.value} placeholder={form.discountType === "PERCENT" ? "10" : "500"} onChange={(e) => set("value", e.target.value)} />
            </label>
            {form.discountType === "PERCENT" && (
              <label className={label}>
                Most it can take off (₦)
                <input inputMode="numeric" className={field} value={form.maxDiscount} placeholder="No limit" onChange={(e) => set("maxDiscount", e.target.value)} />
              </label>
            )}
            <label className={label}>
              Minimum food order (₦)
              <input inputMode="numeric" className={field} value={form.minOrder} placeholder="No minimum" onChange={(e) => set("minOrder", e.target.value)} />
            </label>
            <label className={label}>
              Starts on
              <input type="date" className={`${field} [color-scheme:dark]`} value={form.startsOn} onChange={(e) => set("startsOn", e.target.value)} />
            </label>
            <label className={label}>
              Last day
              <input type="date" className={`${field} [color-scheme:dark]`} value={form.endsOn} min={form.startsOn || undefined} onChange={(e) => set("endsOn", e.target.value)} />
            </label>
            <label className={label}>
              Total uses
              <input inputMode="numeric" className={field} value={form.maxUses} placeholder="No limit" onChange={(e) => set("maxUses", e.target.value)} />
            </label>
            <label className={label}>
              Uses per customer
              <input inputMode="numeric" className={field} value={form.perCustomer} placeholder="No limit" onChange={(e) => set("perCustomer", e.target.value)} />
            </label>
            <label className={`${label} sm:col-span-2`}>
              Note for yourself (optional)
              <input className={field} value={form.note} maxLength={120} placeholder="e.g. Instagram December push" onChange={(e) => set("note", e.target.value)} />
            </label>
          </div>
          <label className="mt-4 flex items-center gap-2 text-sm text-neutral-300">
            <input type="checkbox" checked={form.firstOrderOnly} onChange={(e) => set("firstOrderOnly", e.target.checked)} />
            Only for a customer&apos;s first order
          </label>
          {preview && <p className="mt-4 text-sm text-neutral-300">Customers get <strong className="text-white">{preview}</strong>.</p>}
          <div className="mt-5 flex gap-3">
            <button type="submit" disabled={busy} className="h-10 rounded-lg bg-[#F29F05] px-5 text-xs font-extrabold text-[#2A0505] hover:bg-[#D98C00] disabled:opacity-50">
              {busy ? "Saving…" : editing === "new" ? "Create code" : "Save changes"}
            </button>
            <button type="button" onClick={() => setEditing(null)} className="h-10 rounded-lg bg-neutral-800 px-4 text-xs font-bold text-neutral-200 hover:bg-neutral-700">
              Cancel
            </button>
          </div>
        </form>
      )}

      <section className={card}>
        <h2 className="text-lg font-extrabold text-white">Your codes ({promos.length})</h2>
        {promos.length === 0 ? (
          <p className="mt-3 text-sm text-neutral-400">No codes yet. Create one above, then share it or add it to a link.</p>
        ) : (
          <ul className="mt-2 divide-y divide-neutral-800">
            {promos.map((p) => (
              <li key={p.id} className="flex flex-wrap items-start gap-x-6 gap-y-3 py-4">
                <div className="min-w-[220px] flex-1">
                  <p className="flex flex-wrap items-center gap-2">
                    <span className="font-black tracking-wide text-white">{p.code}</span>
                    <span className={`rounded-md px-2 py-0.5 text-[11px] font-bold ${STATE_STYLE[p.state]}`}>{p.state}</span>
                  </p>
                  <p className="mt-1 text-sm text-neutral-300">{describeTerms(p)}</p>
                  <p className="mt-1 text-xs text-neutral-500">
                    {[
                      p.startsOn && `From ${day(p.startsOn)}`,
                      p.endsOn ? `Last day ${day(p.endsOn)}` : "No end date",
                      p.firstOrderOnly && "First order only",
                      p.perCustomer ? `${p.perCustomer} per customer` : "No limit per customer",
                      p.note,
                    ].filter(Boolean).join(" · ")}
                  </p>
                </div>
                <dl className="flex gap-6 text-sm tabular-nums">
                  <div><dt className="text-xs text-neutral-500">Used</dt><dd className="font-bold text-white">{p.uses}{p.maxUses != null && ` of ${p.maxUses}`}</dd></div>
                  <div><dt className="text-xs text-neutral-500">Given away</dt><dd className="font-bold text-white">{naira(p.given)}</dd></div>
                  <div><dt className="text-xs text-neutral-500">Food sales</dt><dd className="font-bold text-white">{naira(p.sales)}</dd></div>
                </dl>
                <div className="flex gap-4 text-xs font-bold">
                  <button type="button" disabled={busy} className="py-1 text-[#F29F05] hover:underline" onClick={() => { setForm(toForm(p)); setEditing(p.id); window.scrollTo({ top: 0, behavior: "smooth" }); }}>
                    Change
                  </button>
                  <button type="button" disabled={busy} className="py-1 text-neutral-300 hover:underline" onClick={() => run(() => setPromoActiveAction(p.id, !p.isActive), p.isActive ? `${p.code} paused` : `${p.code} is on again`)}>
                    {p.isActive ? "Pause" : "Resume"}
                  </button>
                  {p.canDelete && (
                    <button type="button" disabled={busy} className="py-1 text-red-400 hover:underline" onClick={() => window.confirm(`Delete ${p.code}?`) && run(() => deletePromoAction(p.id), `${p.code} deleted`)}>
                      Delete
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
