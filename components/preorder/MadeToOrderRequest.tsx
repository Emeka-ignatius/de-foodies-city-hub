"use client";

import React, { useState } from "react";
import { saveMadeToOrderRequestAction } from "@/actions/preorder";
import Link from "next/link";
import { madeToOrderMessage, waLink } from "@/lib/whatsapp";
import { DISH_GROUPS, MADE_TO_ORDER, MADE_TO_ORDER_STEPS as STEPS } from "@/constants/lead-content";

const OTHER = "Something else";

type Where = "home" | "delivery";

/**
 * Made-to-order food: soups, stews and chicken. There is no fixed price, so there is nothing to pay here: we collect
 * what they want, and the costed market list is agreed with them on WhatsApp.
 */
export function MadeToOrderRequest({
  id,
  areas,
  businessWhatsApp,
  variant = "full",
  initialDish = "",
}: {
  id: string;
  areas: string[];
  businessWhatsApp: string;
  /** "full": intro, steps and a link to /soups (coming-soon page). "form": just the open form (the /soups page explains the rest). */
  variant?: "full" | "form";
  /** A dish's name, to have it chosen already (from a link like /soups?soup=egusi) */
  initialDish?: string;
}) {
  const [open, setOpen] = useState(variant === "form");
  const [dish, setDish] = useState(initialDish);
  const [other, setOther] = useState("");
  const [where, setWhere] = useState<Where | "">("");
  const [people, setPeople] = useState("");
  const [name, setName] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [area, setArea] = useState("");
  const [note, setNote] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState<string | null>(null);

  const chosen = dish === OTHER ? other.trim() : dish;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chosen) return setError("Choose what you'd like us to cook.");
    if (!where) return setError("Tell us where you'd like it cooked.");
    setError(null);
    setState("sending");
    const r = await saveMadeToOrderRequestAction({
      name,
      whatsapp,
      dish: chosen,
      where,
      people: people.trim() || undefined,
      area: area.trim() || undefined,
      note: note.trim() || undefined,
    }).catch(() => null);
    if (r && r.ok) return setState("sent");
    setState("idle");
    setError(r && !r.ok ? r.error : "Something went wrong. Please try again.");
  };

  const field = "w-full h-11 rounded-xl px-3 text-base bg-transparent focus:outline-none focus:ring-2 focus:ring-[var(--brand-primary)]";
  const fieldStyle = { border: "1px solid var(--brand-outline)", color: "var(--brand-on-surface)" };
  const chip = (on: boolean) =>
    on
      ? { background: "var(--brand-primary)", color: "var(--brand-on-primary)", border: "1px solid var(--brand-primary)" }
      : { background: "transparent", color: "var(--brand-on-surface)", border: "1px solid var(--brand-outline)" };
  const chipClass = "min-h-10 rounded-full px-4 py-2 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-primary)]";
  const legend = "mb-2 text-xs font-bold uppercase tracking-wider";

  return (
    <section id={id} className="scroll-mt-16 rounded-2xl p-5 sm:p-6" style={{ background: "var(--brand-surface)", border: "1px solid var(--brand-outline-variant)" }} aria-labelledby={`${id}-h`}>
      <h2 id={`${id}-h`} className="font-heading font-black text-xl">
        {variant === "form" ? "Tell us what you'd like" : "Made-to-order food"}
      </h2>
      <p className="mt-1 text-sm sm:text-base" style={{ color: "var(--brand-secondary-text)" }}>
        {variant === "form" ? "Free to send. You only pay once you've seen and agreed to the market list." : "Soups, stews and chicken are not on the fixed menu. We cook them fresh, to your order."}
      </p>

      {variant === "full" && (
        <>
          <h3 className="mt-5 text-xs font-bold uppercase tracking-wider" style={{ color: "var(--brand-secondary-text)" }}>
            How it works
          </h3>
          <ol className="mt-2 space-y-2 text-sm">
            {STEPS.map((s, i) => (
              <li key={s} className="flex gap-3">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-black" style={{ background: "var(--brand-primary)", color: "var(--brand-on-primary)" }} aria-hidden="true">
                  {i + 1}
                </span>
                <span className="leading-6">{s}</span>
              </li>
            ))}
          </ol>
          <p className="mt-4 text-sm font-semibold">Pricing is simple: cost of ingredients plus a service charge. Transport or delivery is added where it applies.</p>
          <Link href="/soups" className="mt-2 inline-block text-sm font-semibold underline underline-offset-4" style={{ color: "var(--brand-primary)" }}>
            See everything we cook to order
          </Link>
        </>
      )}

      {state === "sent" ? (
        <div role="status" className="mt-5 space-y-3">
          <p className="font-bold" style={{ color: "var(--brand-success)" }}>
            Got it. We&apos;ll send your market list on WhatsApp.
          </p>
          {businessWhatsApp && (
            <a
              href={waLink(businessWhatsApp, madeToOrderMessage({ name, dish: chosen, where: where as Where, people, area, note }))}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-11 items-center rounded-xl px-5 font-heading font-bold text-sm"
              style={{ background: "var(--brand-primary)", color: "var(--brand-on-primary)" }}
            >
              Send it to us on WhatsApp too
            </a>
          )}
        </div>
      ) : !open ? (
        <button type="button" onClick={() => setOpen(true)} className="mt-5 h-11 px-5 rounded-xl font-heading font-bold text-sm" style={{ background: "var(--brand-primary)", color: "var(--brand-on-primary)" }}>
          Request a dish
        </button>
      ) : (
        <form onSubmit={submit} className="mt-5 space-y-4">
          <fieldset>
            <legend className={legend} style={{ color: "var(--brand-secondary-text)" }}>
              What would you like?
            </legend>
            <div className="space-y-3">
              {DISH_GROUPS.map((g) => (
                <div key={g.id} role="group" aria-label={g.title}>
                  <p className="mb-1.5 text-xs font-semibold" style={{ color: "var(--brand-secondary-text)" }}>
                    {g.title}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {MADE_TO_ORDER.filter((d) => d.group === g.id).map((d) => (
                      <button key={d.slug} type="button" aria-pressed={dish === d.name} onClick={() => setDish(d.name)} className={chipClass} style={chip(dish === d.name)}>
                        {d.name}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
              <div className="flex flex-wrap gap-2">
                <button type="button" aria-pressed={dish === OTHER} onClick={() => setDish(OTHER)} className={chipClass} style={chip(dish === OTHER)}>
                  {OTHER}
                </button>
              </div>
            </div>
            {dish === OTHER && (
              <input value={other} onChange={(e) => setOther(e.target.value)} placeholder="Which dish?" aria-label="Name of the dish" maxLength={60} className={`${field} mt-3`} style={fieldStyle} />
            )}
          </fieldset>

          <fieldset>
            <legend className={legend} style={{ color: "var(--brand-secondary-text)" }}>
              Where should we cook it?
            </legend>
            <div className="flex flex-wrap gap-2">
              <button type="button" aria-pressed={where === "home"} onClick={() => setWhere("home")} className={chipClass} style={chip(where === "home")}>
                Come and cook at my home
              </button>
              <button type="button" aria-pressed={where === "delivery"} onClick={() => setWhere("delivery")} className={chipClass} style={chip(where === "delivery")}>
                Cook at yours and deliver
              </button>
            </div>
          </fieldset>

          <div className="grid gap-3 sm:grid-cols-2">
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" aria-label="Your name" autoComplete="name" required maxLength={80} className={field} style={fieldStyle} />
            <input value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} placeholder="WhatsApp number" aria-label="WhatsApp number" inputMode="tel" autoComplete="tel" required maxLength={25} className={field} style={fieldStyle} />
            <input value={people} onChange={(e) => setPeople(e.target.value)} placeholder="How many people, or how much?" aria-label="How many people, or how much (for example 6 people, or 5 litres)" maxLength={40} className={field} style={fieldStyle} />
            {areas.length > 0 ? (
              <select value={area} onChange={(e) => setArea(e.target.value)} aria-label="Your area" className={field} style={{ ...fieldStyle, background: "var(--brand-surface)" }}>
                <option value="">Your area</option>
                {areas.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
            ) : (
              <input value={area} onChange={(e) => setArea(e.target.value)} placeholder="Your area" aria-label="Your area" maxLength={80} className={field} style={fieldStyle} />
            )}
            <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Anything about how you like it?" aria-label="How you like it" maxLength={300} className={`${field} sm:col-span-2`} style={fieldStyle} />
          </div>

          {error && (
            <p role="alert" className="text-sm font-semibold" style={{ color: "var(--brand-warning)" }}>
              {error}
            </p>
          )}
          <button type="submit" disabled={state === "sending"} className="w-full h-12 rounded-xl font-heading font-bold text-sm disabled:opacity-60" style={{ background: "var(--brand-primary)", color: "var(--brand-on-primary)" }}>
            {state === "sending" ? "Sending…" : "Send my request"}
          </button>
          <p className="text-xs text-center" style={{ color: "var(--brand-secondary-text)" }}>
            Nothing to pay now. You pay after you&apos;ve seen the market list.
          </p>
        </form>
      )}
    </section>
  );
}
