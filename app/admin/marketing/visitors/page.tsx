import React from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { requirePageRole, ADMIN_ROLES } from "@/lib/page-guard";
import { VISITOR_DAYS, footprintsReport, recentFootprints, type FootprintsReport, type RecentFootprint } from "@/lib/footprints-report";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Visitors" };

const naira = (n: number) => `₦${Math.round(n).toLocaleString("en-NG")}`;
const num = (n: number) => n.toLocaleString("en-NG");
const pct = (part: number, whole: number) => (whole > 0 ? `${Math.round((part / whole) * 100)}%` : "–");
const card = "rounded-2xl border border-neutral-800 bg-neutral-900/60 p-6";
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const DEVICE: Record<string, string> = { mobile: "Phone", tablet: "Tablet", desktop: "Computer" };

const lagosTime = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lagos", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso));

function Bars({ title, rows, total, extra }: { title: string; rows: { name: string; visits: number; orders?: number }[]; total: number; extra?: React.ReactNode }) {
  const max = Math.max(1, ...rows.map((r) => r.visits));
  return (
    <section className={card}>
      <h2 className="mb-4 text-base font-extrabold text-white">{title}</h2>
      {rows.length === 0 ? (
        <p className="text-sm text-neutral-500">Nothing yet.</p>
      ) : (
        <ul className="space-y-3">
          {rows.slice(0, 10).map((r) => (
            <li key={r.name}>
              <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
                <span className="truncate text-neutral-200">{DEVICE[r.name] ?? r.name}</span>
                <span className="shrink-0 tabular-nums text-neutral-400">
                  {num(r.visits)} <span className="text-neutral-600">· {pct(r.visits, total)}</span>
                  {r.orders !== undefined && <span className="ml-2 text-emerald-400">{r.orders} paid</span>}
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-neutral-800">
                <div className="h-1.5 rounded-full bg-[#F29F05]" style={{ width: `${(r.visits / max) * 100}%` }} />
              </div>
            </li>
          ))}
        </ul>
      )}
      {extra}
    </section>
  );
}

function Funnel({ steps }: { steps: FootprintsReport["funnel"] }) {
  const top = Math.max(1, steps[0]?.visits ?? 1);
  return (
    <section className={card}>
      <h2 className="text-base font-extrabold text-white">From visit to paid order</h2>
      <p className="mb-4 text-xs text-neutral-500">How many visits reached each step, and how many dropped off before the next one.</p>
      <ol className="space-y-3">
        {steps.map((s, i) => {
          const prev = steps[i - 1];
          const lost = prev ? prev.visits - s.visits : 0;
          return (
            <li key={s.label}>
              <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
                <span className="font-bold text-white">{s.label}</span>
                <span className="tabular-nums text-neutral-300">
                  {num(s.visits)} <span className="text-neutral-500">({pct(s.visits, top)} of visits)</span>
                  {prev && prev.visits > 0 && lost > 0 && <span className="ml-2 text-red-300">−{num(lost)} ({pct(lost, prev.visits)} stopped)</span>}
                </span>
              </div>
              <div className="h-3 rounded-md bg-neutral-800">
                <div className="h-3 rounded-md bg-gradient-to-r from-[#F29F05] to-[#D98C00]" style={{ width: `${Math.max(1, (s.visits / top) * 100)}%` }} />
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function Busy({ hours, weekdays }: { hours: number[]; weekdays: number[] }) {
  const maxH = Math.max(1, ...hours);
  const maxD = Math.max(1, ...weekdays);
  const peak = hours.indexOf(Math.max(...hours));
  return (
    <section className={card}>
      <h2 className="text-base font-extrabold text-white">When people visit (Lagos time)</h2>
      <p className="mb-4 text-xs text-neutral-500">
        {hours.some((h) => h > 0) ? `Busiest hour: ${String(peak).padStart(2, "0")}:00–${String((peak + 1) % 24).padStart(2, "0")}:00. Post just before it.` : "Nothing yet."}
      </p>
      <div className="flex h-28 items-end gap-0.5" aria-label="Visits by hour">
        {hours.map((h, i) => (
          <div key={i} className="flex flex-1 flex-col items-center justify-end gap-1">
            <div className="w-full rounded-t bg-[#F29F05]" style={{ height: `${(h / maxH) * 100}%`, minHeight: h ? 2 : 0 }} title={`${i}:00 · ${h} visits`} />
          </div>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-[10px] text-neutral-500">
        <span>00</span>
        <span>06</span>
        <span>12</span>
        <span>18</span>
        <span>23</span>
      </div>
      <div className="mt-5 grid grid-cols-7 gap-1.5">
        {weekdays.map((d, i) => (
          <div key={i} className="text-center">
            <div className="mx-auto mb-1 flex h-16 items-end">
              <div className="w-full rounded-t bg-neutral-600" style={{ height: `${(d / maxD) * 100}%`, minHeight: d ? 2 : 0 }} />
            </div>
            <p className="text-[11px] text-neutral-400">{WEEKDAYS[i]}</p>
            <p className="text-[11px] tabular-nums text-neutral-500">{d}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

const STEP_STYLE: Record<string, string> = {
  page_view: "bg-neutral-800 text-neutral-300",
  dish_view: "bg-sky-500/10 text-sky-300",
  add_to_cart: "bg-[#F29F05]/15 text-[#F29F05]",
  checkout_start: "bg-violet-500/15 text-violet-300",
  payment_open: "bg-violet-500/15 text-violet-300",
  payment_cancel: "bg-red-500/10 text-red-300",
  checkout_issue: "bg-red-500/10 text-red-300",
  payment_unconfirmed: "bg-[#CCC460]/10 text-[#CCC460]",
  purchase: "bg-emerald-500/15 text-emerald-300",
};

function Footprints({ visits }: { visits: RecentFootprint[] }) {
  return (
    <section className={card}>
      <h2 className="text-base font-extrabold text-white">Footprints: latest visits</h2>
      <p className="mb-4 text-xs text-neutral-500">Every step each visitor took, newest first. Anonymous: no names, phones or emails.</p>
      {visits.length === 0 ? (
        <p className="text-sm text-neutral-500">No visits recorded yet.</p>
      ) : (
        <ul className="divide-y divide-neutral-800">
          {visits.map((v) => {
            const stopped = !v.paid && v.steps.length > 0 ? v.steps[v.steps.length - 1] : null;
            return (
              <li key={v.id} className="py-3">
                <details>
                  <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                    <span className="tabular-nums text-neutral-400">{lagosTime(v.startedAt)}</span>
                    <span className="text-white">
                      {DEVICE[v.device] ?? v.device} · {v.os} · {v.browser}
                    </span>
                    <span className="text-neutral-400">{v.place ?? "Unknown place"}</span>
                    <span className="text-neutral-400">
                      from {v.source}
                      {v.campaign ? ` (${v.campaign})` : ""}
                    </span>
                    {v.isReturning && <span className="rounded-full bg-sky-500/10 px-2 py-0.5 text-[11px] font-bold text-sky-300">Returning</span>}
                    {v.paid ? (
                      <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-bold text-emerald-300">
                        Paid {naira(v.paid.amount)} · {v.paid.orderNumber}
                      </span>
                    ) : stopped ? (
                      <span className="text-[11px] text-neutral-500">Last step: {stopped.text}</span>
                    ) : null}
                    <span className="ml-auto text-xs text-neutral-500">{v.steps.length} steps ▾</span>
                  </summary>
                  <ol className="mt-3 flex flex-wrap items-center gap-1.5">
                    {v.steps.map((s, i) => (
                      <li key={i} className="flex items-center gap-1.5">
                        {i > 0 && <span className="text-neutral-600">→</span>}
                        <span className={`rounded-md px-2 py-1 text-xs ${STEP_STYLE[s.type] ?? "bg-neutral-800 text-neutral-300"}`} title={lagosTime(s.at)}>
                          {s.text}
                        </span>
                      </li>
                    ))}
                  </ol>
                </details>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export default async function VisitorsPage({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  await requirePageRole(ADMIN_ROLES, "/admin/marketing/visitors"); // must run before any data loads (see lib/page-guard.ts)
  const wanted = Number((await searchParams).days);
  const days = VISITOR_DAYS.includes(wanted) ? wanted : 7;
  const data = await Promise.all([footprintsReport(days), recentFootprints(40)]).catch((err) => {
    console.error("[admin/visitors] couldn't load:", err);
    return null;
  });

  if (!data) {
    return (
      <div className="rounded-2xl border border-red-900/60 bg-red-950/30 p-6 text-sm text-red-200">
        <h1 className="mb-2 text-xl font-black text-white">Visitors</h1>
        <p>This page couldn&rsquo;t load. If it&rsquo;s new, the database may still need its update: run <code>npx prisma db push</code>.</p>
      </div>
    );
  }
  const [r, recent] = data;
  const t = r.totals;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-black text-white">Visitors</h1>
          <p className="mt-1 text-sm text-neutral-400">
            {days === 1 ? "Today" : `Last ${days} days`}: who came, on what, from where, what they looked at, and where they stopped.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <nav className="flex gap-2" aria-label="Period">
            {VISITOR_DAYS.map((d) => (
              <Link
                key={d}
                href={`/admin/marketing/visitors?days=${d}`}
                aria-current={d === days ? "true" : undefined}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold ${d === days ? "bg-neutral-200 text-neutral-900" : "bg-neutral-800 text-neutral-300 hover:bg-neutral-700"}`}
              >
                {d === 1 ? "Today" : `${d} days`}
              </Link>
            ))}
          </nav>
          <a href={`/api/admin/marketing/export?type=visits&days=${days}`} className="rounded-lg bg-[#F29F05] px-3 py-1.5 text-xs font-bold text-[#2A0505] hover:brightness-110">
            Download visits (CSV)
          </a>
          <a href={`/api/admin/marketing/export?type=steps&days=${days}`} className="rounded-lg bg-neutral-800 px-3 py-1.5 text-xs font-bold text-neutral-200 hover:bg-neutral-700">
            Download every step (CSV)
          </a>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {[
          ["Visitors", num(t.visitors), "different devices"],
          ["Visits", num(t.visits), `${num(t.pageViews)} pages viewed`],
          ["Returning", pct(t.returning, t.visits), "of visits"],
          ["Paid orders", num(t.orders), "from tracked visits"],
          ["Visits that paid", pct(t.orders, t.visits), "conversion"],
          ["Sales", naira(t.sales), "food after discounts"],
        ].map(([label, value, hint]) => (
          <div key={label} className="rounded-xl border border-neutral-800 bg-neutral-900/60 p-4">
            <p className="text-xs text-neutral-500">{label}</p>
            <p className="mt-1 text-2xl font-black tabular-nums text-white">{value}</p>
            <p className="text-[11px] text-neutral-500">{hint}</p>
          </div>
        ))}
      </div>
      {r.capped && <p className="text-xs text-[#CCC460]">Very busy period: only the latest 20,000 visits are counted. Pick a shorter period for exact numbers.</p>}

      <div className="grid gap-6 lg:grid-cols-2">
        <Funnel steps={r.funnel} />
        <section className={card}>
          <h2 className="text-base font-extrabold text-white">Where checkouts stall</h2>
          <p className="mb-4 text-xs text-neutral-500">Payment window results, and why orders couldn&rsquo;t start.</p>
          <div className="mb-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              ["Opened payment", r.payments.opened],
              ["Closed without paying", r.payments.cancelled],
              ["Confirmation delayed", r.payments.unconfirmed],
              ["Paid", r.payments.paid],
            ].map(([label, value]) => (
              <div key={label as string} className="rounded-lg bg-neutral-800/60 p-3">
                <p className="text-[11px] text-neutral-500">{label}</p>
                <p className="text-lg font-black tabular-nums text-white">{num(value as number)}</p>
              </div>
            ))}
          </div>
          {r.issues.length === 0 ? (
            <p className="text-sm text-neutral-500">No checkout problems recorded.</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {r.issues.map((i) => (
                <li key={i.name} className="flex justify-between gap-3">
                  <span className="text-neutral-200">{i.name}</span>
                  <span className="tabular-nums text-neutral-400">{num(i.count)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <div className="grid gap-6 md:grid-cols-3">
        <Bars title="Device" rows={r.devices} total={t.visits} />
        <Bars title="Phone / computer system" rows={r.os} total={t.visits} />
        <Bars title="Browser or app" rows={r.browsers} total={t.visits} />
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <Bars title="Where visits came from" rows={r.sources} total={t.visits} />
        <Bars
          title="Where visitors are"
          rows={r.places}
          total={t.visits}
          extra={<p className="mt-4 text-[11px] text-neutral-500">Approximate, from the network. People outside your delivery area show here too.</p>}
        />
      </div>

      <section className={card}>
        <h2 className="text-base font-extrabold text-white">Dishes: looked at, added, bought</h2>
        <p className="mb-4 text-xs text-neutral-500">A dish many people open but few add may need a better photo, description or price.</p>
        {r.dishes.length === 0 ? (
          <p className="text-sm text-neutral-500">Nothing yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-left text-sm">
              <thead className="text-xs text-neutral-500">
                <tr>
                  <th className="py-2 pr-4 font-bold">Dish</th>
                  <th className="py-2 pr-4 text-right font-bold">Looked at</th>
                  <th className="py-2 pr-4 text-right font-bold">Added to cart</th>
                  <th className="py-2 pr-4 text-right font-bold">Added after looking</th>
                  <th className="py-2 text-right font-bold">Bought (portions)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-800 text-neutral-300">
                {r.dishes.map((d) => (
                  <tr key={d.id}>
                    <td className="py-2.5 pr-4 font-bold text-white">{d.title}</td>
                    <td className="py-2.5 pr-4 text-right tabular-nums">{num(d.views)}</td>
                    <td className="py-2.5 pr-4 text-right tabular-nums">{num(d.adds)}</td>
                    <td className="py-2.5 pr-4 text-right tabular-nums">{d.views ? pct(Math.min(d.adds, d.views), d.views) : "–"}</td>
                    <td className="py-2.5 text-right tabular-nums">{num(d.bought)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <Bars title="Pages viewed" rows={r.pages.map((p) => ({ name: p.name, visits: p.views }))} total={Math.max(1, t.pageViews)} />
        <Busy hours={r.hours} weekdays={r.weekdays} />
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <section className={card}>
          <h2 className="mb-4 text-base font-extrabold text-white">WhatsApp, phone and social taps</h2>
          {r.contacts.length === 0 ? (
            <p className="text-sm text-neutral-500">Nothing yet.</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {r.contacts.map((c) => (
                <li key={c.name} className="flex justify-between">
                  <span className="capitalize text-neutral-200">{c.name}</span>
                  <span className="tabular-nums text-neutral-400">{num(c.count)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className={card}>
          <h2 className="mb-4 text-base font-extrabold text-white">Promo slides</h2>
          {r.slides.length === 0 ? (
            <p className="text-sm text-neutral-500">No taps on promo slides yet.</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {r.slides.map((s) => (
                <li key={s.name} className="flex justify-between gap-3">
                  <span className="truncate text-neutral-200">{s.name}</span>
                  <span className="shrink-0 tabular-nums text-neutral-400">
                    {num(s.clicks)} taps · {num(s.copies)} code copies
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <Footprints visits={recent} />

      <p className="max-w-3xl text-xs leading-relaxed text-neutral-500">
        Counted on this site only, from the moment this feature went live. Staff signed in to the site are left out, and so are visitors whose browser blocks
        tracking, so numbers are a little lower than reality. A visit ends after 30 minutes away. Visits are kept for 180 days.
      </p>
    </div>
  );
}
