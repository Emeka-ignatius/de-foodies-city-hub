"use client";

import React, { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import type { PreorderDish } from "@/lib/preorder-service";
import { naira } from "@/lib/whatsapp";
import { startingPrice } from "@/lib/starting-price";

export interface PickedMod {
  name: string;
  priceDelta: number;
}

interface Props {
  dish: PreorderDish;
  /** How many of this dish are on the ticket right now (all variations) */
  inTicket: number;
  onAdd: (dish: PreorderDish, mods: PickedMod[]) => void;
}

/** One dish on the menu board. Tap to add; dishes with choices (protein, size…) open a small picker first. */
export function DishCard({ dish, inTicket, onAdd }: Props) {
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<Record<string, string[]>>({});
  const [problem, setProblem] = useState<string | null>(null);
  const [flash, setFlash] = useState(0);

  const hasChoices = dish.groups.length > 0;
  // The cheapest way to order it, not just the base price
  const starting = startingPrice(dish.price, dish.groups.map((g) => ({ required: g.min > 0, options: g.options })));

  const mods: PickedMod[] = dish.groups.flatMap((g) =>
    (picked[g.id] ?? []).map((name) => ({ name, priceDelta: g.options.find((o) => o.name === name)?.priceDelta ?? 0 }))
  );
  const price = dish.price + mods.reduce((n, m) => n + m.priceDelta, 0);

  const toggle = (groupId: string, max: number, name: string) => {
    setProblem(null);
    setPicked((p) => {
      const current = p[groupId] ?? [];
      if (current.includes(name)) return { ...p, [groupId]: current.filter((n) => n !== name) };
      if (max === 1) return { ...p, [groupId]: [name] };
      if (current.length >= max) return p;
      return { ...p, [groupId]: [...current, name] };
    });
  };

  const add = () => {
    for (const g of dish.groups) {
      const n = (picked[g.id] ?? []).length;
      if (n < g.min) {
        setProblem(`Choose ${g.min === 1 ? "one" : `at least ${g.min}`} for “${g.name}”.`);
        return;
      }
    }
    onAdd(dish, mods);
    setFlash((f) => f + 1);
    setOpen(false);
    setPicked({});
    setProblem(null);
  };

  const quickAdd = () => {
    if (hasChoices) {
      setOpen((o) => !o);
      return;
    }
    onAdd(dish, []);
    setFlash((f) => f + 1);
  };

  return (
    <article
      className="group rounded-2xl overflow-hidden flex flex-col transition-transform duration-200 hover:-translate-y-0.5"
      style={{ background: "var(--brand-surface)", border: "1px solid var(--brand-outline-variant)" }}
    >
      {/* Phones: small photo beside the name, so several dishes fit on a screen. Bigger screens: photo on top. */}
      <div className="flex flex-1 sm:flex-col">
        <div className="relative m-3 mr-0 h-24 w-24 shrink-0 overflow-hidden rounded-xl sm:m-0 sm:h-auto sm:w-full sm:aspect-[4/3] sm:rounded-none" style={{ background: "var(--brand-surface-high)" }}>
          {dish.imageUrl ? (
            <Image
              src={dish.imageUrl}
              alt={dish.title}
              fill
              sizes="(min-width: 1024px) 22vw, (min-width: 640px) 45vw, 96px"
              className="object-cover transition-transform duration-500 group-hover:scale-105"
            />
          ) : (
            <div className="absolute inset-0 flex items-center justify-center font-heading font-black text-4xl sm:text-5xl" style={{ color: "var(--brand-surface-highest)" }} aria-hidden="true">
              {dish.title.charAt(0)}
            </div>
          )}
          {inTicket > 0 && (
            <span
              key={flash}
              className="absolute top-1.5 left-1.5 sm:top-3 sm:left-3 rounded-full px-2 py-0.5 sm:px-2.5 sm:py-1 text-xs font-black pf-pop"
              style={{ background: "var(--brand-primary)", color: "var(--brand-on-primary)" }}
            >
              <span className="sm:hidden">×{inTicket}</span>
              <span className="hidden sm:inline">{inTicket} on your ticket</span>
            </span>
          )}
        </div>

        <div className="p-3 sm:p-4 flex min-w-0 flex-col gap-2 sm:gap-3 flex-1">
          <div className="min-w-0">
            <h3 className="font-heading font-bold text-[15px] sm:text-base leading-snug line-clamp-2" style={{ color: "var(--brand-on-surface)" }}>
              {/* A real link to the dish's own page, so search engines can find every dish */}
              <Link href={`/menu/${dish.slug}`} className="hover:underline underline-offset-4">
                {dish.title}
              </Link>
            </h3>
            {dish.description && (
              <p className="mt-1 text-xs sm:text-sm line-clamp-2" style={{ color: "var(--brand-secondary-text)" }}>
                {dish.description}
              </p>
            )}
          </div>

          <div className="mt-auto flex items-center justify-between gap-2">
            <span className="font-heading font-black text-base sm:text-lg tabular-nums whitespace-nowrap" style={{ color: "var(--brand-primary)" }}>
              {starting.from ? "from " : ""}
              {naira(starting.price)}
            </span>
            <button
              type="button"
              onClick={quickAdd}
              aria-expanded={hasChoices ? open : undefined}
              className="h-10 shrink-0 px-4 rounded-xl font-heading font-bold text-sm transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-primary)]"
              style={{ background: "var(--brand-primary)", color: "var(--brand-on-primary)" }}
              aria-label={`${hasChoices ? "Choose options for" : "Add"} ${dish.title}`}
            >
              {hasChoices ? (open ? "Close" : "Choose +") : "Add +"}
            </button>
          </div>
        </div>
      </div>

        {open && (
          <div className="mx-3 mb-3 sm:mx-4 sm:mb-4 rounded-xl p-3 space-y-3" style={{ background: "var(--brand-surface-high)" }}>
            {dish.groups.map((g) => (
              <fieldset key={g.id}>
                <legend className="text-xs font-bold uppercase tracking-wider mb-2" style={{ color: "var(--brand-secondary-text)" }}>
                  {g.name}
                  {g.min > 0 ? " · required" : " · optional"}
                  {g.max > 1 ? ` · up to ${g.max}` : ""}
                </legend>
                <div className="flex flex-wrap gap-2">
                  {g.options.map((o) => {
                    const on = (picked[g.id] ?? []).includes(o.name);
                    return (
                      <button
                        key={o.name}
                        type="button"
                        role={g.max === 1 ? "radio" : "checkbox"}
                        aria-checked={on}
                        onClick={() => toggle(g.id, g.max, o.name)}
                        className="px-3 h-9 rounded-full text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-primary)]"
                        style={
                          on
                            ? { background: "var(--brand-primary)", color: "var(--brand-on-primary)" }
                            : { background: "transparent", color: "var(--brand-on-surface)", border: "1px solid var(--brand-outline)" }
                        }
                      >
                        {o.name}
                        {o.priceDelta !== 0 ? ` +${naira(o.priceDelta)}` : ""}
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            ))}
            {problem && (
              <p role="alert" className="text-sm font-semibold" style={{ color: "var(--brand-warning)" }}>
                {problem}
              </p>
            )}
            <button
              type="button"
              onClick={add}
              className="w-full h-11 rounded-xl font-heading font-bold text-sm transition-transform active:scale-[0.98]"
              style={{ background: "var(--brand-primary)", color: "var(--brand-on-primary)" }}
            >
              Add to ticket · {naira(price)}
            </button>
          </div>
        )}
    </article>
  );
}
