"use client";

import React, { useState, useTransition } from "react";
import { markLeadContactedAction, releasePreordersAction } from "@/actions/preorder-admin";
import { chaseUnpaidMessage, confirmPaidMessage, eventFollowUpMessage, naira, requestFollowUpMessage, waLink } from "@/lib/whatsapp";

interface Paid {
  id: string;
  orderNumber: string;
  foundingNumber: number | null;
  name: string;
  phone: string;
  address: string;
  area: string;
  total: string;
  held: boolean;
  status: string;
  paidAt: string;
  lines: { qty: number; title: string }[];
}
interface Unpaid {
  id: string;
  name: string;
  whatsapp: string;
  area: string;
  cartSummary: string;
  cartTotal: string | null;
  hasOrder: boolean;
  contactedAt: string | null;
  createdAt: string;
}
interface EventLead {
  id: string;
  name: string;
  whatsapp: string;
  note: string;
  contactedAt: string | null;
  createdAt: string;
}

type SoupLead = EventLead & { area: string };

const card = "rounded-2xl border border-neutral-800 bg-neutral-900/60 p-5";
const wa = "inline-flex h-9 items-center rounded-lg bg-[#25D366] px-3 text-xs font-extrabold text-black hover:brightness-110";
const ghost = "inline-flex h-9 items-center rounded-lg border border-neutral-700 px-3 text-xs font-bold text-neutral-200 hover:bg-neutral-800 disabled:opacity-50";

const when = (iso: string) => new Date(iso).toLocaleString("en-NG", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export function PreordersAdmin({ paid, unpaid, events, soups, openingNote }: { paid: Paid[]; unpaid: Unpaid[]; events: EventLead[]; soups: SoupLead[]; openingNote: string }) {
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<string | null>(null);

  const held = paid.filter((p) => p.held && p.status === "CONFIRMED");
  const revenue = paid.reduce((n, p) => n + Number(p.total), 0);
  const waiting = unpaid.filter((u) => !u.contactedAt);

  const release = (ids?: string[]) => {
    const what = ids ? "this pre-order" : `all ${held.length} held pre-orders`;
    if (!window.confirm(`Send ${what} to the kitchen now? Do this on opening day, when you're ready to cook.`)) return;
    start(async () => {
      const r = await releasePreordersAction(ids);
      setMessage(r.ok ? `${r.data.released} pre-order${r.data.released === 1 ? "" : "s"} sent to the kitchen.` : r.error);
    });
  };

  const contacted = (id: string) =>
    start(async () => {
      const r = await markLeadContactedAction(id);
      if (!r.ok) setMessage(r.error);
    });

  return (
    <div className="space-y-8">
      <div className="grid gap-4 sm:grid-cols-3">
        <div className={card}>
          <p className="text-xs font-bold uppercase tracking-wider text-neutral-400">Paid pre-orders</p>
          <p className="mt-2 text-3xl font-black text-white">{paid.length}</p>
          <p className="text-sm text-neutral-400">{naira(revenue)} collected</p>
        </div>
        <div className={card}>
          <p className="text-xs font-bold uppercase tracking-wider text-neutral-400">Waiting for opening day</p>
          <p className="mt-2 text-3xl font-black text-white">{held.length}</p>
          <button type="button" disabled={pending || held.length === 0} onClick={() => release()} className="mt-2 h-9 rounded-lg bg-[#F29F05] px-3 text-xs font-extrabold text-[#2A0505] hover:bg-[#D98C00] disabled:opacity-50">
            Send all to the kitchen
          </button>
        </div>
        <div className={card}>
          <p className="text-xs font-bold uppercase tracking-wider text-neutral-400">Leads to chase</p>
          <p className="mt-2 text-3xl font-black text-white">{waiting.length}</p>
          <p className="text-sm text-neutral-400">gave a number but didn&apos;t pay</p>
        </div>
      </div>

      {message && (
        <p role="status" className="rounded-lg bg-neutral-800 px-4 py-2 text-sm text-neutral-100">
          {message}
        </p>
      )}

      <section className={card} aria-labelledby="paid-h">
        <h2 id="paid-h" className="text-lg font-black text-white">
          Paid pre-orders
        </h2>
        {paid.length === 0 ? (
          <p className="mt-3 text-sm text-neutral-400">None yet. They appear here the moment a payment is confirmed.</p>
        ) : (
          <ul className="mt-4 divide-y divide-neutral-800">
            {paid.map((o) => (
              <li key={o.id} className="py-4 flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <p className="font-bold text-white">
                    {o.foundingNumber ? `#${o.foundingNumber} · ` : ""}
                    {o.name} <span className="font-normal text-neutral-400">· {o.phone}</span>
                  </p>
                  <p className="text-sm text-neutral-300">{o.lines.map((l) => `${l.qty}× ${l.title}`).join(", ")}</p>
                  <p className="text-xs text-neutral-400">
                    {o.address}
                    {o.area ? `, ${o.area}` : ""} · {naira(o.total)} · paid {when(o.paidAt)}
                  </p>
                  <p className="text-xs">
                    {o.status === "CANCELLED" ? (
                      <span className="text-red-300">Cancelled</span>
                    ) : o.held ? (
                      <span className="text-[#F29F05]">Held for opening day</span>
                    ) : (
                      <span className="text-emerald-300">With the kitchen ({o.status.toLowerCase().replace("_", " ")})</span>
                    )}
                  </p>
                </div>
                <div className="flex gap-2">
                  <a className={wa} target="_blank" rel="noopener noreferrer" href={waLink(o.phone, confirmPaidMessage({ name: o.name, foundingNumber: o.foundingNumber, opening: openingNote }))}>
                    WhatsApp
                  </a>
                  {o.held && o.status === "CONFIRMED" && (
                    <button type="button" className={ghost} disabled={pending} onClick={() => release([o.id])}>
                      Send to kitchen
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-4 text-xs text-neutral-500">To refund or cancel a pre-order, open it in Orders.</p>
      </section>

      <section className={card} aria-labelledby="lead-h">
        <h2 id="lead-h" className="text-lg font-black text-white">
          Leads to chase
        </h2>
        <p className="mt-1 text-sm text-neutral-400">These people gave a name and WhatsApp number but haven&apos;t paid. One tap opens WhatsApp with the message already written.</p>
        {unpaid.length === 0 ? (
          <p className="mt-3 text-sm text-neutral-400">Nobody waiting.</p>
        ) : (
          <ul className="mt-4 divide-y divide-neutral-800">
            {unpaid.map((l) => (
              <li key={l.id} className="py-3 flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-bold text-white">
                    {l.name} <span className="font-normal text-neutral-400">· {l.whatsapp}</span>
                  </p>
                  <p className="text-sm text-neutral-300">{l.cartSummary || "Nothing on their ticket"}{l.cartTotal ? ` · about ${naira(l.cartTotal)}` : ""}</p>
                  <p className="text-xs text-neutral-400">
                    {l.hasOrder ? "Reached payment" : "Left before payment"} · {when(l.createdAt)}
                    {l.contactedAt ? ` · messaged ${when(l.contactedAt)}` : ""}
                  </p>
                </div>
                <div className="flex gap-2">
                  <a className={wa} target="_blank" rel="noopener noreferrer" href={waLink(l.whatsapp, chaseUnpaidMessage({ name: l.name, cartSummary: l.cartSummary, total: l.cartTotal }))} onClick={() => !l.contactedAt && contacted(l.id)}>
                    WhatsApp
                  </a>
                  {!l.contactedAt && (
                    <button type="button" className={ghost} disabled={pending} onClick={() => contacted(l.id)}>
                      Mark messaged
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={card} aria-labelledby="soup-h">
        <h2 id="soup-h" className="text-lg font-black text-white">
          Made-to-order requests (soups, stews, chicken)
        </h2>
        <p className="mt-1 text-sm text-neutral-400">Send each person their costed market list on WhatsApp.</p>
        {soups.length === 0 ? (
          <p className="mt-3 text-sm text-neutral-400">No requests yet.</p>
        ) : (
          <ul className="mt-4 divide-y divide-neutral-800">
            {soups.map((l) => (
              <li key={l.id} className="py-3 flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-bold text-white">
                    {l.name} <span className="font-normal text-neutral-400">· {l.whatsapp}</span>
                  </p>
                  <p className="text-sm text-neutral-300">{l.note}</p>
                  <p className="text-xs text-neutral-400">
                    {l.area ? `${l.area} · ` : ""}
                    {when(l.createdAt)}
                    {l.contactedAt ? ` · messaged ${when(l.contactedAt)}` : ""}
                  </p>
                </div>
                <a className={wa} target="_blank" rel="noopener noreferrer" href={waLink(l.whatsapp, requestFollowUpMessage({ name: l.name, note: l.note }))} onClick={() => !l.contactedAt && contacted(l.id)}>
                  WhatsApp
                </a>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={card} aria-labelledby="event-h">
        <h2 id="event-h" className="text-lg font-black text-white">
          Event enquiries
        </h2>
        {events.length === 0 ? (
          <p className="mt-3 text-sm text-neutral-400">No enquiries yet.</p>
        ) : (
          <ul className="mt-4 divide-y divide-neutral-800">
            {events.map((l) => (
              <li key={l.id} className="py-3 flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-bold text-white">
                    {l.name} <span className="font-normal text-neutral-400">· {l.whatsapp}</span>
                  </p>
                  <p className="text-sm text-neutral-300">{l.note || "No details given"}</p>
                  <p className="text-xs text-neutral-400">
                    {when(l.createdAt)}
                    {l.contactedAt ? ` · messaged ${when(l.contactedAt)}` : ""}
                  </p>
                </div>
                <div className="flex gap-2">
                  <a className={wa} target="_blank" rel="noopener noreferrer" href={waLink(l.whatsapp, eventFollowUpMessage({ name: l.name, note: l.note }))} onClick={() => !l.contactedAt && contacted(l.id)}>
                    WhatsApp
                  </a>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
