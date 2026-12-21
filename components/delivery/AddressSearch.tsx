"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import { quoteDeliveryAction, searchDeliveryAddressAction, type DeliveryQuoteResult } from "@/actions/delivery";
import { PREP_RANGE } from "@/lib/prep-time";
import { naira } from "@/lib/whatsapp";
import type { CourierChoice, CourierId } from "@/lib/delivery-pricing";
import { tokenAlive } from "@/lib/delivery-token"; // our signed tokens carry their own expiry; an expired one is refused at checkout, so don't reuse it

export interface LocatedAddress {
  /** Signed map point (or standard-fee pass) to send with the order */
  token: string;
  feeNaira: number;
  /** Where Google placed it, shown back so the customer can check */
  label: string;
  /** false when the standard fee applies (search unavailable or no courier could price it) */
  priced: boolean;
  /** Who delivers: the customer's pick from `choices`. Null with the standard fee. */
  courier: CourierId | null;
  /** Ways to deliver here, cheapest first (Chowdeck, our rider) */
  choices: CourierChoice[];
  /** Rough road distance from the kitchen */
  km: number | null;
  /** The kitchen that cooks it (when routed by the cart) */
  branchName?: string | null;
  /** "later": cooked when the nearer kitchen opens. Sent with the order; the server checks it again. */
  when?: "now" | "later";
  /** The kitchens that could cook it: now, and a nearer one that's closed today */
  routes?: DeliveryQuoteResult["routes"];
  /** The standard fee, used when no courier could price a route */
  flatFee?: number;
}

/** The same address with a different courier picked. */
export function withCourier(l: LocatedAddress, id: CourierId): LocatedAddress {
  const c = l.choices.find((x) => x.id === id);
  return c ? { ...l, courier: c.id, feeNaira: c.feeNaira } : l;
}

/** The same address cooked now or later: switches to that kitchen's prices, keeping the courier if it can deliver. */
export function withWhen(l: LocatedAddress, when: "now" | "later"): LocatedAddress {
  const r = l.routes?.[when];
  if (!r) return l;
  const pick = r.choices.find((c) => c.id === l.courier) ?? r.choices[0];
  return { ...l, when, choices: r.choices, km: r.km, branchName: r.branchName, courier: pick?.id ?? null, feeNaira: pick?.feeNaira ?? l.flatFee ?? l.feeNaira, priced: !!pick };
}

const cap = (t: string | null | undefined) => (t ? t[0].toUpperCase() + t.slice(1) : "");

// ── Browser layer: the same address searched again on this phone never leaves the phone ──
const CACHE_KEY = "df-address-search";
type Option = { label: string; token: string };

const normalise = (q: string) => q.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

function readCache(): Record<string, Option[]> {
  try {
    return JSON.parse(localStorage.getItem(CACHE_KEY) || "{}");
  } catch {
    return {};
  }
}

function cachedSearch(q: string): Option[] | null {
  const hit = readCache()[normalise(q)];
  return hit?.length && hit.every((o) => tokenAlive(o.token)) ? hit : null;
}

function saveSearch(q: string, options: Option[]) {
  try {
    const all = readCache();
    for (const [k, v] of Object.entries(all)) if (!v.every((o) => tokenAlive(o.token))) delete all[k]; // tidy expired
    all[normalise(q)] = options;
    const keys = Object.keys(all);
    if (keys.length > 10) delete all[keys[0]];
    localStorage.setItem(CACHE_KEY, JSON.stringify(all));
  } catch {
    /* private mode or storage full: the server caches too */
  }
}

interface Props {
  value: string;
  onChange: (v: string) => void;
  located: LocatedAddress | null;
  onLocated: (l: LocatedAddress | null) => void;
  inputRef?: React.Ref<HTMLInputElement>;
  /** Lets a <label htmlFor> point at the input */
  inputId?: string;
  /** Lets a parent's own button (the phone's main button) run the search */
  searchRef?: React.MutableRefObject<(() => void) | null>;
  placeholder?: string;
  inputClassName: string;
  inputStyle?: React.CSSProperties;
  buttonStyle: React.CSSProperties;
  /** Colours for the status lines, so it fits the receipt and the checkout */
  tone: { muted: string; error: string; accent: string };
  /**
   * The dishes in the cart. With them, the nearest open kitchen that can cook them all is chosen and priced (and a
   * nearer closed one offered for later). Without them (pre-orders), delivery is priced from the main kitchen.
   */
  menuItemIds?: string[];
}

/**
 * Delivery address with a Search button. Google is only asked when the customer presses Search on the full address,
 * never while they type, which keeps the Maps bill down. Prices come from Chowdeck (live quote) and our own rider
 * (distance bands) for that exact place, and the customer picks who delivers.
 * Editing the address afterwards clears the fee, so the price always matches what the rider will be sent to.
 */
export function AddressSearch({ value, onChange, located, onLocated, inputRef, inputId, searchRef, placeholder, inputClassName, inputStyle, buttonStyle, tone, menuItemIds }: Props) {
  const uid = useId();
  const radioName = `delivery-courier-${uid}`; // several of these can be on one page (cart and checkout)
  const whenName = `delivery-when-${uid}`;
  const cartKey = menuItemIds ? [...new Set(menuItemIds)].sort().join(",") : null;
  const [busy, setBusy] = useState<"search" | "quote" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [options, setOptions] = useState<Option[] | null>(null);

  const pick = async (o: { label: string; token: string }, keep?: LocatedAddress | null) => {
    setBusy("quote");
    setError(null);
    const r = await quoteDeliveryAction(o.token, cartKey ? cartKey.split(",") : undefined).catch(() => null);
    setBusy(null);
    if (!r || !r.ok) return setError(r && !r.ok ? r.error : "Couldn't get a delivery price. Please try again.");
    setOptions(null);
    const best = r.data.choices[0]; // cheapest first
    const routes = r.data.routes;
    const base: LocatedAddress = {
      token: o.token,
      feeNaira: best?.feeNaira ?? r.data.feeNaira,
      label: o.label,
      priced: !!best,
      courier: best?.id ?? null,
      choices: r.data.choices,
      km: r.data.km,
      routes,
      flatFee: r.data.feeNaira,
      branchName: (routes?.now ?? routes?.later)?.branchName ?? null,
      when: routes && !routes.now ? "later" : "now",
    };
    // Re-priced because the cart changed: keep what the customer had chosen where it still applies.
    let next = base;
    if (keep?.when === "later" && routes?.later) next = withWhen(next, "later");
    if (keep?.courier) next = withCourier(next, keep.courier);
    onLocated(next);
  };

  // The cart changed after pricing (a dish only the main kitchen makes, say): price it again so the fee shown is the
  // fee charged. Only for addresses priced with a cart, and only when the dishes really changed.
  const pricedFor = useRef(cartKey);
  useEffect(() => {
    if (pricedFor.current === cartKey) return;
    pricedFor.current = cartKey;
    if (!located?.routes || !located.token || !located.label) return;
    const again = { label: located.label, token: located.token };
    const t = setTimeout(() => void pick(again, located), 400); // waits for quick +/- taps to settle
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a change of dishes should trigger this
  }, [cartKey]);

  const search = async () => {
    if (busy) return;
    const q = value.trim();
    if (q.length < 8) return setError("Type your full address (house number, street and area), then search.");
    setError(null);
    setOptions(null);
    onLocated(null);

    let found = cachedSearch(q);
    if (!found) {
      setBusy("search");
      const r = await searchDeliveryAddressAction(q).catch(() => null);
      setBusy(null);
      if (!r || !r.ok) return setError(r && !r.ok ? r.error : "Search failed. Please try again.");
      if (r.data.status === "flat") return onLocated({ token: r.data.token, feeNaira: r.data.feeNaira, label: "", priced: false, courier: null, choices: [], km: null });
      found = r.data.options;
      saveSearch(q, found);
    }
    if (found.length === 1) return pick(found[0]);
    setOptions(found);
  };

  useEffect(() => {
    if (!searchRef) return;
    searchRef.current = search;
    return () => {
      searchRef.current = null;
    };
  });

  return (
    <div>
      <div className="mt-1 flex gap-2">
        <input
          ref={inputRef}
          id={inputId}
          value={value}
          onChange={(e) => {
            onChange(e.target.value);
            if (located || options) {
              onLocated(null);
              setOptions(null);
            }
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              search();
            }
          }}
          autoComplete="street-address"
          enterKeyHint="search"
          placeholder={placeholder ?? "House number, street, area, landmark"}
          maxLength={200}
          className={`${inputClassName} min-w-0 flex-1`}
          style={inputStyle}
        />
        <button
          type="button"
          onClick={search}
          disabled={!!busy}
          className="shrink-0 rounded-xl px-4 text-sm font-bold disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2"
          style={buttonStyle}>
          {busy === "search" ? "Searching…" : located ? "Search again" : "Search"}
        </button>
      </div>

      <div aria-live="polite" className="mt-2 text-xs leading-relaxed">
        {busy === "quote" && <p style={{ color: tone.muted }}>Getting your delivery price…</p>}
        {error && (
          <p role="alert" className="font-bold" style={{ color: tone.error }}>
            {error}
          </p>
        )}
        {options && !busy && (
          <div>
            <p className="font-bold" style={{ color: tone.muted }}>
              Which one is yours?
            </p>
            <ul className="mt-1 space-y-1">
              {options.map((o) => (
                <li key={o.token}>
                  <button type="button" onClick={() => pick(o)} className="w-full text-left rounded-lg px-3 py-2 underline-offset-2 hover:underline" style={{ border: `1px solid ${tone.muted}`, color: tone.accent }}>
                    {o.label}
                  </button>
                </li>
              ))}
            </ul>
            <p className="mt-1" style={{ color: tone.muted }}>
              None of these? Add your area or a landmark and search again.
            </p>
          </div>
        )}
        {located && !busy && (
          <div>
            <p style={{ color: tone.muted }}>
              {located.label ? (
                <>
                  <span aria-hidden="true">📍 </span>
                  {located.label}
                  {located.km ? ` · about ${Math.max(1, Math.round(located.km))} km from our ${located.branchName ? `${located.branchName} ` : ""}kitchen` : ""}
                  {located.choices.length < 2 ? " · " : ""}
                </>
              ) : null}
              {located.choices.length < 2 && (
                <span className="font-bold" style={{ color: tone.accent }}>
                  Delivery {naira(located.feeNaira)}
                  {located.choices[0] ? ` by ${located.choices[0].label}` : ""}
                </span>
              )}
            </p>
            {located.routes?.now && located.routes.later && (
              <fieldset className="mt-2">
                <legend className="font-bold" style={{ color: tone.muted }}>
                  When should we cook it?
                </legend>
                <div className="mt-1 grid gap-1.5">
                  {(["now", "later"] as const).map((w) => {
                    const r = located.routes![w]!;
                    const on = (located.when ?? "now") === w;
                    const fee = r.choices[0]?.feeNaira ?? located.flatFee ?? located.feeNaira;
                    return (
                      <label
                        key={w}
                        className="flex cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2"
                        style={{ border: `${on ? 2 : 1}px solid ${on ? tone.accent : tone.muted}` }}>
                        <span className="flex items-center gap-2">
                          <input type="radio" name={whenName} checked={on} onChange={() => onLocated(withWhen(located, w))} style={{ accentColor: tone.accent }} />
                          <span>
                            <span className="block font-bold" style={{ color: on ? tone.accent : undefined }}>
                              {w === "now" ? `Now · ready in ${PREP_RANGE}` : cap(r.atText)}
                            </span>
                            <span className="block" style={{ color: tone.muted }}>
                              {w === "now" ? `From our ${r.branchName} kitchen` : `From our ${r.branchName} kitchen, nearer to you`}
                            </span>
                          </span>
                        </span>
                        <span className="shrink-0 font-bold tabular-nums" style={{ color: on ? tone.accent : undefined }}>
                          {r.choices.length > 1 ? "from " : ""}
                          {naira(fee)}
                        </span>
                      </label>
                    );
                  })}
                </div>
                {located.routes.later.hoursText && (
                  <p className="mt-1" style={{ color: tone.muted }}>
                    Our {located.routes.later.branchName} kitchen cooks {located.routes.later.hoursText.replace(/^Every day/, "every day")}. Choose it, pay now, and we&apos;ll start cooking {located.routes.later.atText}.
                  </p>
                )}
              </fieldset>
            )}
            {!located.routes?.now && located.routes?.later && (
              <p className="mt-2 font-bold" style={{ color: tone.accent }}>
                Our kitchens are closed right now. Order now and our {located.routes.later.branchName} kitchen will start cooking it {located.routes.later.atText}.
              </p>
            )}
            {located.choices.length > 1 && (
              <fieldset className="mt-2">
                <legend className="font-bold" style={{ color: tone.muted }}>
                  Who should deliver?
                </legend>
                <div className="mt-1 grid gap-1.5">
                  {located.choices.map((c) => {
                    const on = located.courier === c.id;
                    return (
                      <label
                        key={c.id}
                        className="flex cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2"
                        style={{ border: `${on ? 2 : 1}px solid ${on ? tone.accent : tone.muted}` }}>
                        <span className="flex items-center gap-2">
                          <input
                            type="radio"
                            name={radioName}
                            checked={on}
                            onChange={() => onLocated(withCourier(located, c.id))}
                            style={{ accentColor: tone.accent }}
                          />
                          <span className="font-bold" style={{ color: on ? tone.accent : undefined }}>
                            {c.label}
                          </span>
                        </span>
                        <span className="font-bold tabular-nums" style={{ color: on ? tone.accent : undefined }}>
                          {naira(c.feeNaira)}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>
            )}
            {located.label && <p className="mt-1" style={{ color: tone.muted }}>Wrong place? Edit the address and search again.</p>}
          </div>
        )}
        {!located && !options && !busy && !error && value.trim().length >= 8 && (
          <p style={{ color: tone.muted }}>Press Search to see your delivery price.</p>
        )}
      </div>
    </div>
  );
}
