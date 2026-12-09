"use client";

import React, { useState } from "react";
import { saveEventLeadAction } from "@/actions/preorder";
import { cateringRequestMessage, waLink } from "@/lib/whatsapp";
import { EVENT_TYPES } from "@/constants/lead-content";

/**
 * Catering quote request for /catering. Saved as an "event" lead (shown in /admin/preorders) with the event type,
 * date, guest count and area folded into the note, then the customer can also send it to us on WhatsApp.
 */
export function CateringRequest({ id, areas, businessWhatsApp }: { id: string; areas: string[]; businessWhatsApp: string }) {
  const [eventType, setEventType] = useState("");
  const [date, setDate] = useState("");
  const [guests, setGuests] = useState("");
  const [area, setArea] = useState("");
  const [name, setName] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [details, setDetails] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState<string | null>(null);

  const prettyDate = date ? new Date(`${date}T12:00:00`).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" }) : "";

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!eventType) return setError("Choose the kind of event.");
    if (!date) return setError("Add the event date (an estimate is fine).");
    if (!guests.trim()) return setError("Tell us roughly how many guests.");
    setError(null);
    setState("sending");
    const note = [eventType, prettyDate, `${guests.trim()} guests`, area.trim() || null, details.trim() || null].filter(Boolean).join(" · ").slice(0, 500);
    const r = await saveEventLeadAction({ name, whatsapp, note }).catch(() => null);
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
  const label = "mb-1.5 block text-xs font-bold uppercase tracking-wider";
  const today = new Date().toISOString().slice(0, 10);

  return (
    <section id={id} className="scroll-mt-20 rounded-2xl p-5 sm:p-6" style={{ background: "var(--brand-surface)", border: "1px solid var(--brand-outline-variant)" }} aria-labelledby={`${id}-h`}>
      <h2 id={`${id}-h`} className="font-heading font-black text-xl">
        Request a catering quote
      </h2>
      <p className="mt-1 text-sm sm:text-base" style={{ color: "var(--brand-secondary-text)" }}>
        Free to send. We reply on WhatsApp with a menu and a full quote before you commit to anything.
      </p>

      {state === "sent" ? (
        <div role="status" className="mt-5 space-y-3">
          <p className="font-bold" style={{ color: "var(--brand-success)" }}>
            We&apos;ve got your request. We&apos;ll message you on WhatsApp with a menu and quote.
          </p>
          {businessWhatsApp && (
            <a
              href={waLink(businessWhatsApp, cateringRequestMessage({ name, eventType, date: prettyDate, guests, area, note: details }))}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-11 items-center rounded-xl px-5 font-heading font-bold text-sm"
              style={{ background: "var(--brand-primary)", color: "var(--brand-on-primary)" }}>
              Send it to us on WhatsApp too
            </a>
          )}
        </div>
      ) : (
        <form onSubmit={submit} className="mt-5 space-y-4" noValidate>
          <fieldset>
            <legend className={label} style={{ color: "var(--brand-secondary-text)" }}>
              What&apos;s the event?
            </legend>
            <div className="flex flex-wrap gap-2">
              {EVENT_TYPES.map((t) => (
                <button key={t} type="button" aria-pressed={eventType === t} onClick={() => setEventType(t)} className={chipClass} style={chip(eventType === t)}>
                  {t}
                </button>
              ))}
            </div>
          </fieldset>

          <div className="grid gap-3 sm:grid-cols-2">
            <label>
              <span className={label} style={{ color: "var(--brand-secondary-text)" }}>Event date</span>
              <input type="date" min={today} value={date} onChange={(e) => setDate(e.target.value)} required className={field} style={fieldStyle} />
            </label>
            <label>
              <span className={label} style={{ color: "var(--brand-secondary-text)" }}>Number of guests</span>
              <input value={guests} onChange={(e) => setGuests(e.target.value)} placeholder="e.g. 80" inputMode="numeric" required maxLength={20} className={field} style={fieldStyle} />
            </label>
            <label>
              <span className={label} style={{ color: "var(--brand-secondary-text)" }}>Your name</span>
              <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required maxLength={80} className={field} style={fieldStyle} />
            </label>
            <label>
              <span className={label} style={{ color: "var(--brand-secondary-text)" }}>WhatsApp number</span>
              <input value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} inputMode="tel" autoComplete="tel" required maxLength={25} className={field} style={fieldStyle} />
            </label>
            <label className="sm:col-span-2">
              <span className={label} style={{ color: "var(--brand-secondary-text)" }}>Area or venue</span>
              {areas.length > 0 ? (
                <select value={area} onChange={(e) => setArea(e.target.value)} className={field} style={{ ...fieldStyle, background: "var(--brand-surface)" }}>
                  <option value="">Choose an area</option>
                  {areas.map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </select>
              ) : (
                <input value={area} onChange={(e) => setArea(e.target.value)} placeholder="e.g. Lekki Phase 1" maxLength={80} className={field} style={fieldStyle} />
              )}
            </label>
            <label className="sm:col-span-2">
              <span className={label} style={{ color: "var(--brand-secondary-text)" }}>What would you like? (optional)</span>
              <textarea
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                placeholder="e.g. Jollof and fried rice, chicken, plantain, salad. Budget around ₦…"
                rows={3}
                maxLength={300}
                className={`${field} h-auto py-2.5`}
                style={fieldStyle}
              />
            </label>
          </div>

          {error && (
            <p role="alert" className="text-sm font-semibold" style={{ color: "var(--brand-warning)" }}>
              {error}
            </p>
          )}
          <button type="submit" disabled={state === "sending"} className="w-full h-12 rounded-xl font-heading font-bold text-sm disabled:opacity-60" style={{ background: "var(--brand-primary)", color: "var(--brand-on-primary)" }}>
            {state === "sending" ? "Sending…" : "Get my quote"}
          </button>
        </form>
      )}
    </section>
  );
}
