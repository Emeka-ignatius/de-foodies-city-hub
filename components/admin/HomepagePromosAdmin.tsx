"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  copySeasonAction,
  createSeasonAction,
  createSlideAction,
  deleteSeasonAction,
  deleteSlideAction,
  moveSlideAction,
  saveSiteSettingsAction,
  setSeasonActiveAction,
  setSlideActiveAction,
  updateSeasonAction,
  updateSlideAction,
} from "@/actions/homepage-promos";
import { unwrap, type ActionResult } from "@/lib/action-result";
import type { AdminPromosData, PublicSlide } from "@/lib/homepage-promos";
import { dayEnd, shortDate, WEEKDAYS, type SeasonStatus, type SlideStatus } from "@/lib/homepage-promo-rules";
import { PromoSlideCard } from "@/components/home/PromoSlideCard";
import { PhotoField } from "./PhotoField";

const field = "h-10 w-full px-3 rounded-lg bg-neutral-950 border border-neutral-700 text-white text-sm focus:outline-none focus:border-[#F29F05]";
const card = "rounded-2xl border border-neutral-800 bg-neutral-900/60 p-6";
const btn = "px-4 py-2 rounded-lg bg-[#F29F05] text-[#2A0505] text-xs font-extrabold hover:bg-[#D98C00] disabled:opacity-50";
const ghost = "px-3 py-1.5 rounded-lg bg-neutral-800 text-neutral-200 text-xs font-bold hover:bg-neutral-700 disabled:opacity-50";
const danger = "text-xs font-bold text-red-400 hover:underline disabled:opacity-50";
const label = "block text-xs font-bold text-neutral-400 mb-1";
const naira = (n: number) => `₦${n.toLocaleString("en-NG")}`;

type SlideForm = AdminPromosData["slides"][number]["input"];
type SeasonForm = AdminPromosData["seasons"][number]["input"];

const STATUS_STYLE: Record<SlideStatus | SeasonStatus, string> = {
  Live: "bg-emerald-500/10 text-emerald-400 border-emerald-500/30",
  Scheduled: "bg-sky-500/10 text-sky-300 border-sky-500/30",
  Paused: "bg-neutral-700/40 text-neutral-300 border-neutral-600",
  Off: "bg-neutral-700/40 text-neutral-300 border-neutral-600",
  Ended: "bg-neutral-800 text-neutral-500 border-neutral-700",
  "Not today": "bg-[#CCC460]/10 text-[#CCC460] border-[#CCC460]/30",
  "Code not live": "bg-red-500/10 text-red-300 border-red-500/30",
  Hidden: "bg-neutral-700/40 text-neutral-400 border-neutral-600",
};

const STATUS_HELP: Partial<Record<SlideStatus, string>> = {
  "Not today": "Shows only on its chosen days",
  "Code not live": "Its promo code is paused, ended or used up",
  Hidden: "The whole slider is switched off",
};

function Pill({ status }: { status: SlideStatus | SeasonStatus }) {
  return <span className={`inline-block whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${STATUS_STYLE[status]}`}>{status}</span>;
}

function Switch({ on, onChange, disabled, label: name }: { on: boolean; onChange: (v: boolean) => void; disabled?: boolean; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={name}
      disabled={disabled}
      onClick={() => onChange(!on)}
      className={`relative h-7 w-12 shrink-0 rounded-full transition-colors disabled:opacity-50 ${on ? "bg-[#F29F05]" : "bg-neutral-700"}`}
    >
      <span className={`absolute top-1 h-5 w-5 rounded-full bg-white transition-all ${on ? "left-6" : "left-1"}`} />
    </button>
  );
}

const EMPTY_SLIDE: SlideForm = {
  tag: "",
  headline: "",
  highlight: "",
  body: "",
  promoCodeId: null,
  ctaLabel: "",
  ctaType: "URL",
  ctaTarget: "",
  priceLabel: "",
  showEndDate: false,
  imageUrl: "",
  theme: "MAROON",
  startsOn: null,
  endsOn: null,
  weekdays: [],
};

const EMPTY_SEASON: SeasonForm = {
  name: "",
  title: "",
  chipLabel: "",
  badgeLabel: "",
  bentoTag: "",
  bentoTitle: "",
  bentoText: "",
  bentoCtaLabel: "",
  bentoImageUrl: "",
  startsOn: null,
  endsOn: null,
  autoHideAtEnd: true,
  dishes: [],
};

/** The form as the server expects it: blank optional fields become null. */
const slideInput = (f: SlideForm) => ({ ...f, promoCodeId: f.promoCodeId || null, startsOn: f.startsOn || null, endsOn: f.endsOn || null });
const seasonInput = (f: SeasonForm) => ({ ...f, startsOn: f.startsOn || null, endsOn: f.endsOn || null });

export function HomepagePromosAdmin({ data }: { data: AdminPromosData }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [editingSlide, setEditingSlide] = useState<{ id: string | null; form: SlideForm } | null>(null);
  const [editingSeason, setEditingSeason] = useState<{ id: string | null; form: SeasonForm } | null>(null);
  const [seconds, setSeconds] = useState(String(data.settings.autoplaySeconds));

  /** Runs a server action, shows the result, and reloads the data. True when it worked. */
  const run = async <T,>(call: () => Promise<ActionResult<T>>, ok: string) => {
    setBusy(true);
    try {
      unwrap(await call());
      toast.success(ok);
      router.refresh();
      return true;
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Something went wrong. Please try again.");
      return false;
    } finally {
      setBusy(false);
    }
  };

  const saveSettings = (promoSliderEnabled: boolean) =>
    run(() => saveSiteSettingsAction({ promoSliderEnabled, autoplaySeconds: Number(seconds) }), promoSliderEnabled === data.settings.promoSliderEnabled ? "Saved" : promoSliderEnabled ? "Slider is on" : "Slider is hidden");

  const liveSlides = data.slides.filter((s) => s.status === "Live");
  const liveSeason = data.seasons.find((s) => s.status === "Live");
  const shows = [
    data.settings.promoSliderEnabled && liveSlides.length > 0 ? `${liveSlides.length} promo slide${liveSlides.length === 1 ? "" : "s"}` : null,
    liveSeason ? `${liveSeason.input.title} (${liveSeason.input.dishes.length} dishes)` : null,
  ].filter(Boolean);
  const headSeason = liveSeason ?? data.seasons.find((s) => s.isActive) ?? data.seasons[0];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-black text-white">Promos &amp; seasonal</h1>
        <p className="mt-1 text-sm text-neutral-400">Switch sections on or off without deleting anything.</p>
        <p className="mt-3 inline-block rounded-lg bg-neutral-900 px-3 py-2 text-sm text-neutral-200">
          <span className="font-bold text-white">Website now shows:</span> {shows.length ? shows.join(" · ") : "no promos or seasonal section"}
        </p>
      </div>

      {/* ── master switches ── */}
      <div className="grid gap-4 md:grid-cols-2">
        <div className={card}>
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-lg font-extrabold text-white">Ongoing promos slider</h2>
              <p className="mt-1 text-xs text-neutral-400">{data.settings.promoSliderEnabled ? "On: showing on the homepage" : "Off: hidden from customers"}</p>
            </div>
            <Switch label="Ongoing promos slider" on={data.settings.promoSliderEnabled} disabled={busy} onChange={(v) => saveSettings(v)} />
          </div>
          <div className="mt-4 flex items-end gap-2">
            <label className="w-40">
              <span className={label}>Seconds per slide (2–15)</span>
              <input type="number" min={2} max={15} value={seconds} onChange={(e) => setSeconds(e.target.value)} className={field} />
            </label>
            <button type="button" className={ghost} disabled={busy || Number(seconds) === data.settings.autoplaySeconds} onClick={() => saveSettings(data.settings.promoSliderEnabled)}>
              Save
            </button>
          </div>
        </div>

        <div className={card}>
          {headSeason ? (
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-lg font-extrabold text-white">{headSeason.input.name}</h2>
                <p className="mt-1 text-xs text-neutral-400">
                  {headSeason.status === "Live" ? "On: showing on the homepage" : headSeason.status === "Off" ? "Off: hidden from customers" : headSeason.status === "Scheduled" ? "On, starts on its start date" : "Ended: hidden after its end date"}
                </p>
                {headSeason.input.autoHideAtEnd && headSeason.endsLabel && <p className="mt-1 text-xs text-neutral-500">Hides by itself after {headSeason.endsLabel}</p>}
              </div>
              <Switch
                label={headSeason.input.name}
                on={headSeason.isActive}
                disabled={busy}
                onChange={(v) => run(() => setSeasonActiveAction(headSeason.id, v), v ? `${headSeason.input.name} is on` : `${headSeason.input.name} is hidden`)}
              />
            </div>
          ) : (
            <div>
              <h2 className="text-lg font-extrabold text-white">Seasonal section</h2>
              <p className="mt-1 text-xs text-neutral-400">No season yet. Add one below, e.g. Christmas 2026.</p>
            </div>
          )}
        </div>
      </div>

      {/* ── slides ── */}
      <section className={card}>
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-lg font-extrabold text-white">Slides</h2>
          <button type="button" className={btn} onClick={() => setEditingSlide({ id: null, form: EMPTY_SLIDE })}>
            Add slide
          </button>
        </div>

        {editingSlide && (
          <SlideEditor
            data={data}
            initial={editingSlide.form}
            isNew={!editingSlide.id}
            busy={busy}
            onCancel={() => setEditingSlide(null)}
            onSave={async (f) => {
              const id = editingSlide.id;
              const ok = await run(() => (id ? updateSlideAction(id, slideInput(f)) : createSlideAction(slideInput(f))), id ? "Slide saved" : "Slide added");
              if (ok) setEditingSlide(null);
            }}
          />
        )}

        {data.slides.length === 0 ? (
          <p className="text-sm text-neutral-400">No slides yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="text-xs text-neutral-500">
                <tr>
                  <th className="py-2 pr-3 font-bold">Order</th>
                  <th className="py-2 pr-3 font-bold">Slide</th>
                  <th className="py-2 pr-3 font-bold">Details</th>
                  <th className="py-2 pr-3 font-bold">Dates</th>
                  <th className="py-2 pr-3 font-bold">Status</th>
                  <th className="py-2 pr-3 font-bold">On</th>
                  <th className="py-2 font-bold" />
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-800 text-neutral-300">
                {data.slides.map((s, n) => (
                  <tr key={s.id}>
                    <td className="py-3 pr-3">
                      <div className="flex flex-col gap-1">
                        <button type="button" aria-label="Move up" className={ghost} disabled={busy || n === 0} onClick={() => run(() => moveSlideAction(s.id, "up"), "Order saved")}>
                          ↑
                        </button>
                        <button type="button" aria-label="Move down" className={ghost} disabled={busy || n === data.slides.length - 1} onClick={() => run(() => moveSlideAction(s.id, "down"), "Order saved")}>
                          ↓
                        </button>
                      </div>
                    </td>
                    <td className="py-3 pr-3">
                      <div className="flex items-center gap-3">
                        {s.input.imageUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={s.input.imageUrl} alt="" className="h-12 w-12 rounded-lg object-cover border border-neutral-700" />
                        ) : (
                          <div className="h-12 w-12 rounded-lg border border-dashed border-neutral-700" />
                        )}
                        <div>
                          <p className="font-bold text-white">
                            {s.input.headline} {s.input.highlight && <span className="text-[#F29F05]">{s.input.highlight}</span>}
                          </p>
                          {s.input.tag && <p className="text-xs text-neutral-500">{s.input.tag}</p>}
                        </div>
                      </div>
                    </td>
                    <td className="py-3 pr-3 text-xs">
                      <p>{s.input.theme.charAt(0) + s.input.theme.slice(1).toLowerCase()} theme</p>
                      {s.codeText && <p>Code {s.codeText}</p>}
                      {s.input.weekdays.length > 0 && <p>{s.input.weekdays.map((d) => WEEKDAYS[d]).join(", ")} only</p>}
                    </td>
                    <td className="py-3 pr-3 text-xs">
                      {s.input.startsOn || s.input.endsOn ? `${s.input.startsOn ? shortDate(new Date(`${s.input.startsOn}T12:00:00+01:00`)) : "Now"} – ${s.input.endsOn ? shortDate(new Date(`${s.input.endsOn}T12:00:00+01:00`)) : "no end"}` : "Always"}
                    </td>
                    <td className="py-3 pr-3">
                      <Pill status={s.status} />
                      {STATUS_HELP[s.status] && <p className="mt-1 text-[11px] text-neutral-500">{STATUS_HELP[s.status]}</p>}
                    </td>
                    <td className="py-3 pr-3">
                      <Switch label={`Show ${s.input.headline}`} on={s.isActive} disabled={busy} onChange={(v) => run(() => setSlideActiveAction(s.id, v), v ? "Slide is on" : "Slide paused")} />
                    </td>
                    <td className="py-3 text-right whitespace-nowrap">
                      <button type="button" className={ghost} onClick={() => setEditingSlide({ id: s.id, form: s.input })}>
                        Edit
                      </button>{" "}
                      <button
                        type="button"
                        className={danger}
                        disabled={busy}
                        onClick={() => window.confirm(`Delete the slide "${s.input.headline}"? Pausing it keeps it for later.`) && run(() => deleteSlideAction(s.id), "Slide deleted")}
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* ── seasons ── */}
      <section className={card}>
        <div className="mb-4 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-extrabold text-white">Seasons</h2>
            <p className="text-xs text-neutral-500">One season shows at a time: a chip in the category row, a card beside catering, and a section of dishes.</p>
          </div>
          <button type="button" className={btn} onClick={() => setEditingSeason({ id: null, form: EMPTY_SEASON })}>
            New season
          </button>
        </div>

        {editingSeason && (
          <SeasonEditor
            data={data}
            initial={editingSeason.form}
            isNew={!editingSeason.id}
            busy={busy}
            onCancel={() => setEditingSeason(null)}
            onSave={async (f) => {
              const id = editingSeason.id;
              const ok = await run(() => (id ? updateSeasonAction(id, seasonInput(f)) : createSeasonAction(seasonInput(f))), id ? "Season saved" : "Season added. Switch it on when it's ready.");
              if (ok) setEditingSeason(null);
            }}
          />
        )}

        {data.seasons.length === 0 ? (
          <p className="text-sm text-neutral-400">No seasons yet.</p>
        ) : (
          <div className="space-y-3">
            {data.seasons.map((s) => (
              <div key={s.id} className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-neutral-800 p-4">
                <div>
                  <div className="flex items-center gap-2">
                    <p className="font-bold text-white">{s.input.name}</p>
                    <Pill status={s.status} />
                  </div>
                  <p className="mt-1 text-xs text-neutral-400">
                    “{s.input.title}” · {s.input.dishes.length} dish{s.input.dishes.length === 1 ? "" : "es"}
                    {s.endsLabel ? ` · until ${s.endsLabel}` : ""}
                    {s.input.autoHideAtEnd && s.endsLabel ? " (hides by itself)" : ""}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <Switch label={`Show ${s.input.name}`} on={s.isActive} disabled={busy} onChange={(v) => run(() => setSeasonActiveAction(s.id, v), v ? `${s.input.name} is on` : `${s.input.name} is hidden`)} />
                  <button type="button" className={ghost} onClick={() => setEditingSeason({ id: s.id, form: s.input })}>
                    Edit
                  </button>
                  <button type="button" className={ghost} disabled={busy} onClick={() => run(() => copySeasonAction(s.id), "Copied. Set the new dates, then switch it on.")}>
                    Copy
                  </button>
                  <button
                    type="button"
                    className={danger}
                    disabled={busy}
                    onClick={() => window.confirm(`Delete "${s.input.name}"? Switching it off keeps it for next year.`) && run(() => deleteSeasonAction(s.id), "Season deleted")}
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

// ───────────────────────── slide editor ─────────────────────────

function SlideEditor({
  data,
  initial,
  isNew,
  busy,
  onCancel,
  onSave,
}: {
  data: AdminPromosData;
  initial: SlideForm;
  isNew: boolean;
  busy: boolean;
  onCancel: () => void;
  onSave: (f: SlideForm) => void;
}) {
  const [f, setF] = useState<SlideForm>(initial);
  const set = <K extends keyof SlideForm>(k: K, v: SlideForm[K]) => setF((p) => ({ ...p, [k]: v }));
  const dish = f.ctaType === "DISH" ? data.dishes.find((d) => d.id === f.ctaTarget) : undefined;

  const preview: PublicSlide = {
    id: "preview",
    tag: f.tag || null,
    headline: f.headline || "Your headline",
    highlight: f.highlight || null,
    body: f.body || null,
    code: data.codes.find((c) => c.id === f.promoCodeId)?.code ?? null,
    ctaLabel: f.ctaLabel || null,
    ctaType: f.ctaType,
    ctaTarget: f.ctaTarget || null,
    priceLabel: f.priceLabel || null,
    endsLabel: f.showEndDate && f.endsOn ? shortDate(dayEnd(f.endsOn)!) : null,
    imageUrl: f.imageUrl || null,
    theme: f.theme,
  };
  const price = f.priceLabel || (dish ? naira(dish.price) : null);

  return (
    <div className="mb-6 rounded-xl border border-[#F29F05]/40 bg-neutral-950/60 p-5">
      <h3 className="mb-4 font-extrabold text-white">{isNew ? "New slide" : "Edit slide"}</h3>

      {/* Live preview: the same card the homepage uses */}
      <div className="mb-5 flex flex-wrap items-end gap-4">
        <div className="w-full max-w-[720px]">
          <p className={label}>Desktop</p>
          <div className="h-[320px]">
            <PromoSlideCard slide={preview} price={price} preview />
          </div>
        </div>
        <div className="w-[322px]">
          <p className={label}>Phone</p>
          <div className="h-[224px]">
            <PromoSlideCard slide={preview} price={price} preview />
          </div>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-3">
          <div>
            <span className={label}>Theme</span>
            <div className="flex gap-2">
              {(["MAROON", "BLUSH", "GOLD"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  aria-pressed={f.theme === t}
                  onClick={() => set("theme", t)}
                  className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-bold ${f.theme === t ? "border-[#F29F05] text-white" : "border-neutral-700 text-neutral-400"}`}
                >
                  <span className="h-4 w-4 rounded-full" style={{ background: t === "MAROON" ? "#590202" : t === "BLUSH" ? "#f6e1dc" : "#f29f05" }} />
                  {t.charAt(0) + t.slice(1).toLowerCase()}
                </button>
              ))}
            </div>
          </div>
          <label className="block">
            <span className={label}>Tag (small pill), e.g. PROMO CODE · LIVE</span>
            <input className={field} value={f.tag} maxLength={32} onChange={(e) => set("tag", e.target.value)} />
          </label>
          <div className="grid grid-cols-3 gap-2">
            <label className="col-span-2 block">
              <span className={label}>Headline</span>
              <input className={field} value={f.headline} maxLength={60} onChange={(e) => set("headline", e.target.value)} />
            </label>
            <label className="block">
              <span className={label}>Gold text after it</span>
              <input className={field} value={f.highlight} maxLength={24} onChange={(e) => set("highlight", e.target.value)} />
            </label>
          </div>
          <label className="block">
            <span className={label}>Short text (desktop only)</span>
            <input className={field} value={f.body} maxLength={140} onChange={(e) => set("body", e.target.value)} />
          </label>
          <div>
            <span className={label}>Photo (a PNG with a see-through background looks best on maroon and gold)</span>
            <PhotoField value={f.imageUrl} onChange={(u) => set("imageUrl", u)} onError={(m) => toast.error(m)} />
          </div>
        </div>

        <div className="space-y-3">
          <label className="block">
            <span className={label}>Promo code (optional: shows the code, and hides the slide when the code stops working)</span>
            <select className={field} value={f.promoCodeId ?? ""} onChange={(e) => set("promoCodeId", e.target.value || null)}>
              <option value="">No code</option>
              {data.codes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code}
                </option>
              ))}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="block">
              <span className={label}>Button text</span>
              <input className={field} value={f.ctaLabel} maxLength={24} placeholder="Order now" onChange={(e) => set("ctaLabel", e.target.value)} />
            </label>
            <label className="block">
              <span className={label}>Button goes to</span>
              <select className={field} value={f.ctaType} onChange={(e) => setF((p) => ({ ...p, ctaType: e.target.value as SlideForm["ctaType"], ctaTarget: "" }))}>
                <option value="DISH">A dish (adds it to the cart)</option>
                <option value="CATEGORY">A menu category</option>
                <option value="URL">A page or link</option>
              </select>
            </label>
          </div>
          {f.ctaType === "DISH" && (
            <select className={field} value={f.ctaTarget} onChange={(e) => set("ctaTarget", e.target.value)} aria-label="Dish">
              <option value="">Choose a dish</option>
              {data.dishes.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.title} ({naira(d.price)})
                </option>
              ))}
            </select>
          )}
          {f.ctaType === "CATEGORY" && (
            <select className={field} value={f.ctaTarget} onChange={(e) => set("ctaTarget", e.target.value)} aria-label="Category">
              <option value="">Choose a category</option>
              {data.categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          )}
          {f.ctaType === "URL" && <input className={field} value={f.ctaTarget} placeholder="/catering or https://…" onChange={(e) => set("ctaTarget", e.target.value)} aria-label="Link" />}
          <label className="block">
            <span className={label}>Price to show (optional{f.ctaType === "DISH" ? "; empty = the dish's price" : ""})</span>
            <input className={field} value={f.priceLabel} maxLength={20} placeholder="₦3,000" onChange={(e) => set("priceLabel", e.target.value)} />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="block">
              <span className={label}>Starts (empty = now)</span>
              <input type="date" className={field} value={f.startsOn ?? ""} onChange={(e) => set("startsOn", e.target.value || null)} />
            </label>
            <label className="block">
              <span className={label}>Ends (empty = no end)</span>
              <input type="date" className={field} value={f.endsOn ?? ""} onChange={(e) => set("endsOn", e.target.value || null)} />
            </label>
          </div>
          <label className="flex items-center gap-2 text-sm text-neutral-300">
            <input type="checkbox" checked={f.showEndDate} onChange={(e) => set("showEndDate", e.target.checked)} />
            Show “Ends …” on the slide (its end date, or its code&rsquo;s)
          </label>
          <div>
            <span className={label}>Days it shows (none ticked = every day)</span>
            <div className="flex flex-wrap gap-1.5">
              {WEEKDAYS.map((d, i) => {
                const on = f.weekdays.includes(i);
                return (
                  <button
                    key={d}
                    type="button"
                    aria-pressed={on}
                    onClick={() => set("weekdays", on ? f.weekdays.filter((x) => x !== i) : [...f.weekdays, i])}
                    className={`h-9 w-11 rounded-lg border text-xs font-bold ${on ? "border-[#F29F05] bg-[#F29F05]/15 text-white" : "border-neutral-700 text-neutral-400"}`}
                  >
                    {d}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      <div className="mt-5 flex gap-2">
        <button type="button" className={btn} disabled={busy} onClick={() => onSave(f)}>
          {busy ? "Saving…" : isNew ? "Add slide" : "Save slide"}
        </button>
        <button type="button" className={ghost} onClick={onCancel}>
          Cancel
        </button>
      </div>
    </div>
  );
}

// ───────────────────────── season editor ─────────────────────────

function SeasonEditor({
  data,
  initial,
  isNew,
  busy,
  onCancel,
  onSave,
}: {
  data: AdminPromosData;
  initial: SeasonForm;
  isNew: boolean;
  busy: boolean;
  onCancel: () => void;
  onSave: (f: SeasonForm) => void;
}) {
  const [f, setF] = useState<SeasonForm>(initial);
  const [search, setSearch] = useState("");
  const set = <K extends keyof SeasonForm>(k: K, v: SeasonForm[K]) => setF((p) => ({ ...p, [k]: v }));
  const dishById = useMemo(() => new Map(data.dishes.map((d) => [d.id, d])), [data.dishes]);
  const chosen = new Set(f.dishes.map((d) => d.menuItemId));
  const matches = search.trim()
    ? data.dishes.filter((d) => !chosen.has(d.id) && `${d.title} ${d.category}`.toLowerCase().includes(search.trim().toLowerCase())).slice(0, 8)
    : [];

  const move = (i: number, by: -1 | 1) =>
    setF((p) => {
      const list = [...p.dishes];
      const j = i + by;
      if (j < 0 || j >= list.length) return p;
      [list[i], list[j]] = [list[j], list[i]];
      return { ...p, dishes: list };
    });

  return (
    <div className="mb-6 rounded-xl border border-[#F29F05]/40 bg-neutral-950/60 p-5">
      <h3 className="mb-4 font-extrabold text-white">{isNew ? "New season" : "Edit season"}</h3>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <label className="block">
              <span className={label}>Name (admin only)</span>
              <input className={field} value={f.name} maxLength={60} placeholder="Christmas 2026" onChange={(e) => set("name", e.target.value)} />
            </label>
            <label className="block">
              <span className={label}>Section title</span>
              <input className={field} value={f.title} maxLength={60} placeholder="Christmas specials" onChange={(e) => set("title", e.target.value)} />
            </label>
            <label className="block">
              <span className={label}>Chip in the category row</span>
              <input className={field} value={f.chipLabel} maxLength={20} placeholder="Christmas" onChange={(e) => set("chipLabel", e.target.value)} />
            </label>
            <label className="block">
              <span className={label}>Badge on each dish</span>
              <input className={field} value={f.badgeLabel} maxLength={20} placeholder="CHRISTMAS" onChange={(e) => set("badgeLabel", e.target.value)} />
            </label>
            <label className="block">
              <span className={label}>Starts (empty = as soon as it&rsquo;s on)</span>
              <input type="date" className={field} value={f.startsOn ?? ""} onChange={(e) => set("startsOn", e.target.value || null)} />
            </label>
            <label className="block">
              <span className={label}>Ends (shown as “Here till …”)</span>
              <input type="date" className={field} value={f.endsOn ?? ""} onChange={(e) => set("endsOn", e.target.value || null)} />
            </label>
          </div>
          <label className="flex items-center gap-2 text-sm text-neutral-300">
            <input type="checkbox" checked={f.autoHideAtEnd} onChange={(e) => set("autoHideAtEnd", e.target.checked)} />
            Hide everything for this season by itself after the end date
          </label>

          <div className="rounded-lg border border-neutral-800 p-3 space-y-2">
            <p className="text-xs font-bold text-neutral-300">Card beside “Event coming up?” (desktop; leave the title empty for no card)</p>
            <div className="grid grid-cols-2 gap-2">
              <input className={field} value={f.bentoTag} maxLength={32} placeholder="CHRISTMAS · PRE-ORDER" aria-label="Card tag" onChange={(e) => set("bentoTag", e.target.value)} />
              <input className={field} value={f.bentoTitle} maxLength={60} placeholder="Christmas party trays" aria-label="Card title" onChange={(e) => set("bentoTitle", e.target.value)} />
            </div>
            <input className={field} value={f.bentoText} maxLength={140} placeholder="Jollof, proteins and sides for the whole family." aria-label="Card text" onChange={(e) => set("bentoText", e.target.value)} />
            <input className={field} value={f.bentoCtaLabel} maxLength={24} placeholder="See Christmas menu" aria-label="Card button" onChange={(e) => set("bentoCtaLabel", e.target.value)} />
            <PhotoField value={f.bentoImageUrl} onChange={(u) => set("bentoImageUrl", u)} onError={(m) => toast.error(m)} />
          </div>
        </div>

        <div className="space-y-3">
          <label className="block">
            <span className={label}>Add dishes from the menu (they keep their normal prices)</span>
            <input className={field} value={search} placeholder="Search dishes…" onChange={(e) => setSearch(e.target.value)} />
          </label>
          {matches.length > 0 && (
            <ul className="rounded-lg border border-neutral-800 divide-y divide-neutral-800">
              {matches.map((d) => (
                <li key={d.id}>
                  <button
                    type="button"
                    className="flex w-full items-center justify-between px-3 py-2 text-left text-sm text-neutral-200 hover:bg-neutral-800"
                    onClick={() => {
                      set("dishes", [...f.dishes, { menuItemId: d.id, badgeLabel: "" }]);
                      setSearch("");
                    }}
                  >
                    <span>
                      {d.title} <span className="text-xs text-neutral-500">· {d.category}</span>
                    </span>
                    <span className="text-xs text-neutral-400">{naira(d.price)} +</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {f.dishes.length === 0 ? (
            <p className="text-xs text-neutral-500">No dishes yet. The season only shows once it has at least one.</p>
          ) : (
            <ol className="space-y-2">
              {f.dishes.map((d, i) => {
                const dish = dishById.get(d.menuItemId);
                return (
                  <li key={d.menuItemId} className="flex items-center gap-2 rounded-lg border border-neutral-800 p-2">
                    <span className="w-5 text-center text-xs text-neutral-500">{i + 1}</span>
                    <span className="flex-1 text-sm text-white">
                      {dish?.title ?? "Removed dish"} {dish && <span className="text-xs text-neutral-500">{naira(dish.price)}</span>}
                    </span>
                    <input
                      className="h-8 w-28 rounded-md bg-neutral-950 border border-neutral-700 px-2 text-xs text-white"
                      value={d.badgeLabel}
                      maxLength={20}
                      placeholder={f.badgeLabel || "Badge"}
                      aria-label={`Badge for ${dish?.title ?? "dish"}`}
                      onChange={(e) => set("dishes", f.dishes.map((x, n) => (n === i ? { ...x, badgeLabel: e.target.value } : x)))}
                    />
                    <button type="button" aria-label="Move up" className={ghost} disabled={i === 0} onClick={() => move(i, -1)}>
                      ↑
                    </button>
                    <button type="button" aria-label="Move down" className={ghost} disabled={i === f.dishes.length - 1} onClick={() => move(i, 1)}>
                      ↓
                    </button>
                    <button type="button" className={danger} onClick={() => set("dishes", f.dishes.filter((_, n) => n !== i))}>
                      Remove
                    </button>
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      </div>

      <div className="mt-5 flex gap-2">
        <button type="button" className={btn} disabled={busy} onClick={() => onSave(f)}>
          {busy ? "Saving…" : isNew ? "Add season" : "Save season"}
        </button>
        <button type="button" className={ghost} onClick={onCancel}>
          Cancel
        </button>
      </div>
    </div>
  );
}
