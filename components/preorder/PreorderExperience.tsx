"use client";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Image from "next/image";
import Link from "next/link";
import type { PreorderDish } from "@/lib/preorder-service";
import { DishCard, type PickedMod } from "./DishCard";
import { TicketPeek, type PrintedLine } from "./TicketPeek";
import { CategoryBar, categoryId } from "./CategoryBar";
import { MadeToOrderRequest } from "./MadeToOrderRequest";
import { AddressSearch, type LocatedAddress } from "@/components/delivery/AddressSearch";
import { useTicketDrawer } from "./useTicketDrawer";
import { packCharge } from "@/constants/pricing";
import { openPaystackModal } from "@/lib/paystack";
import { PromoField } from "@/components/checkout/PromoField";
import { usePromo } from "@/hooks/use-promo";
import { currentVisit } from "@/lib/visit-store";
import {
  confirmPreorderPaymentAction,
  createPreorderAction,
  saveEventLeadAction,
  saveLeadAction,
  type PreorderReceipt,
} from "@/actions/preorder";
import {
  customerOrderMessage,
  naira,
  normalizePhone,
  shareMessage,
  waLink,
} from "@/lib/whatsapp";

interface Props {
  menu: PreorderDish[];
  areas: string[];
  openingNote: string;
  foundingSpots: number;
  foundingTaken: number;
  foundingPerk: string;
  taxRate: number;
  paystackKey: string;
  businessWhatsApp: string;
  siteUrl: string;
}

interface Line {
  key: string;
  dishId: string;
  title: string;
  unit: number;
  qty: number;
  mods: PickedMod[];
}

interface Draft {
  lines: Line[];
  name: string;
  whatsapp: string;
  address: string;
  area: string;
  email: string;
}

const DRAFT_KEY = "df-preorder-draft-v1";

const toItems = (lines: Line[]) =>
  lines.map((l) => ({
    menuItemId: l.dishId,
    quantity: l.qty,
    selectedModifiers: l.mods.map((m) => ({
      name: m.name,
      priceDelta: String(m.priceDelta),
    })),
  }));

/** Numbers glide to their new value, like a till printing. Skipped for people who ask for less motion. */
function useCountUp(target: number) {
  const [value, setValue] = useState(target);
  const from = useRef(target);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      from.current = target;
      setValue(target);
      return;
    }
    const start = performance.now();
    const a = from.current;
    let raf = 0;
    const tick = (t: number) => {
      const p = Math.min(1, (t - start) / 450);
      const cur = a + (target - a) * (1 - Math.pow(1 - p, 3));
      from.current = cur;
      setValue(cur);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target]);
  return value;
}

const PAPER = "#FBEFE6";
const INK = "#3A0A0A";
const INK_SOFT = "#6B3B36"; // 7.6:1 on the paper

const inputClass =
  "w-full bg-transparent border-0 border-b-2 border-dashed px-0 py-2 text-base font-semibold placeholder:font-normal focus:outline-none focus:border-solid";

export function PreorderExperience(props: Props) {
  const {
    menu,
    areas,
    openingNote,
    foundingSpots,
    foundingTaken,
    foundingPerk,
    taxRate,
    paystackKey,
    businessWhatsApp,
    siteUrl,
  } = props;

  const [lines, setLines] = useState<Line[]>([]);
  const [name, setName] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [address, setAddress] = useState("");
  const [area, setArea] = useState("");
  const [email, setEmail] = useState("");
  const [showEmail, setShowEmail] = useState(false);
  const [phase, setPhase] = useState<"build" | "paying" | "done">("build");
  const [notice, setNotice] = useState<{
    kind: "error" | "warning";
    title: string;
    message: string;
  } | null>(null);
  const [receipt, setReceipt] = useState<PreorderReceipt | null>(null);
  const [paid, setPaid] = useState<{
    lines: Line[];
    sub: number;
    discount: number;
    tax: number;
    packs: number;
    delivery: number;
    total: number;
  } | null>(null);
  const [tried, setTried] = useState(false);
  /** Set once the address has been searched: its signed map point, the courier picked and its fee */
  const [located, setLocated] = useState<LocatedAddress | null>(null);
  const lastSaved = useRef("");
  const [lastPrinted, setLastPrinted] = useState<PrintedLine | null>(null);
  /** Set when someone taps a dish after paying */
  const [nudge, setNudge] = useState(false);
  const { isPhone, open, openTicket, closeTicket, drawerRef, bodyRef, handleProps, reveal } = useTicketDrawer();
  const nameRef = useRef<HTMLInputElement>(null);
  const phoneRef = useRef<HTMLInputElement>(null);
  const addressRef = useRef<HTMLInputElement>(null);
  const searchAddress = useRef<(() => void) | null>(null);
  const areaRef = useRef<HTMLInputElement & HTMLSelectElement>(null);
  const stampRef = useRef<HTMLDivElement>(null);

  // Remember the ticket on this phone, so closing the tab doesn't lose the order.
  useEffect(() => {
    try {
      const raw = localStorage.getItem(DRAFT_KEY);
      if (!raw) return;
      const d = JSON.parse(raw) as Partial<Draft>;
      const valid = new Set(menu.map((m) => m.id));
      setLines((d.lines ?? []).filter((l) => valid.has(l.dishId) && l.qty > 0));
      setName(d.name ?? "");
      setWhatsapp(d.whatsapp ?? "");
      setAddress(d.address ?? "");
      setArea(d.area ?? "");
      setEmail(d.email ?? "");
    } catch {
      /* private window or bad data: start fresh */
    }
  }, [menu]);
  useEffect(() => {
    if (phase === "done") return;
    try {
      localStorage.setItem(
        DRAFT_KEY,
        JSON.stringify({
          lines,
          name,
          whatsapp,
          address,
          area,
          email,
        } satisfies Draft),
      );
    } catch {
      /* ignore */
    }
  }, [lines, name, whatsapp, address, area, email, phase]);

  const sub = lines.reduce((n, l) => n + l.unit * l.qty, 0);
  const promo = usePromo({ food: sub, email, phone: whatsapp });
  const discount = promo.discount;
  const tax = Math.round((sub - discount) * taxRate * 100) / 100;
  // Priced for this address (Chowdeck or our rider) once it's been searched; nothing is added until then.
  const delivery = lines.length && located ? located.feeNaira : 0;
  // Takeaway packs: meals have their own, loose items share one (the server works it out again).
  const packs = packCharge(lines.map((l) => ({ pack: menu.find((d) => d.id === l.dishId)?.pack ?? null, quantity: l.qty })), "DELIVERY");
  const total = sub - discount + tax + packs + delivery;
  // Once paid, the ticket shows a frozen copy, so tapping "Add" on the menu can't change a paid ticket.
  const view = paid ?? { lines, sub, discount, tax, packs, delivery, total };
  const shownTotal = useCountUp(view.total);
  const count = lines.reduce((n, l) => n + l.qty, 0);

  const phone = normalizePhone(whatsapp);
  const nameOk = name.trim().length >= 2;
  const contactOk = nameOk && !!phone;
  const addressOk = address.trim().length >= 5 && !!located;
  const areaOk = areas.length === 0 || areas.includes(area);
  const canPay = lines.length > 0 && contactOk && addressOk && areaOk;

  // The moment we have a name and a number, keep a lead on file (even if they never pay).
  useEffect(() => {
    if (phase !== "build" || !contactOk || lines.length === 0) return;
    const sig = JSON.stringify([
      name.trim(),
      phone,
      lines.map((l) => [l.key, l.qty]),
    ]);
    if (sig === lastSaved.current) return;
    const t = setTimeout(() => {
      lastSaved.current = sig;
      saveLeadAction({
        name: name.trim(),
        whatsapp,
        items: toItems(lines),
      }).catch(() => {
        lastSaved.current = "";
      });
    }, 1200);
    return () => clearTimeout(t);
  }, [phase, contactOk, name, phone, whatsapp, lines]);

  const addToTicket = useCallback((dish: PreorderDish, mods: PickedMod[]) => {
    if (phase === "done") {
      // The paid ticket stays as it is; show them how to start a new one.
      setNudge(true);
      openTicket();
      return;
    }
    const key = `${dish.id}|${mods
      .map((m) => m.name)
      .sort()
      .join(",")}`;
    const unit = dish.price + mods.reduce((n, m) => n + m.priceDelta, 0);
    setNotice(null);
    setLastPrinted((p) => ({ n: (p?.n ?? 0) + 1, title: dish.title, price: unit }));
    navigator.vibrate?.(12); // a small tick on phones that support it
    setLines((prev) => {
      const at = prev.findIndex((l) => l.key === key);
      if (at >= 0)
        return prev.map((l, i) =>
          i === at ? { ...l, qty: Math.min(50, l.qty + 1) } : l,
        );
      return [
        ...prev,
        { key, dishId: dish.id, title: dish.title, unit, qty: 1, mods },
      ];
    });
  }, [phase, openTicket]);

  const changeQty = (key: string, delta: number) =>
    setLines((prev) =>
      prev.flatMap((l) =>
        l.key !== key
          ? [l]
          : l.qty + delta <= 0
            ? []
            : [{ ...l, qty: Math.min(50, l.qty + delta) }],
      ),
    );

  const handlePay = async () => {
    setTried(true);
    setNotice(null);
    if (!canPay) return;
    setPhase("paying");

    const created = await createPreorderAction({
      name: name.trim(),
      whatsapp,
      address: address.trim(),
      area: area || undefined,
      deliveryLocation: located?.token,
      deliveryCourier: located?.courier ?? undefined,
      email: email.trim() || undefined,
      items: toItems(lines),
      promoCode: discount > 0 ? promo.applied?.code : undefined,
      visit: currentVisit(),
    }).catch(() => null);

    if (!created || !created.ok) {
      setPhase("build");
      // The code may have just run out: check it again, so the next try isn't stopped by it.
      if (discount > 0) promo.recheck();
      setNotice({
        kind: "error",
        title: "We couldn't start your order",
        message: `${created && !created.ok ? created.error : "Something went wrong on our side."} Nothing has been charged.`,
      });
      return;
    }

    const o = created.data;
    // The fee is quoted again when the order is made; charge (and show) exactly what the server worked out.
    const chargedDelivery = o.deliveryFee;
    const chargedPacks = o.packFee;
    const chargedTotal = o.total;
    if (located && (chargedDelivery !== located.feeNaira || o.deliveryCourier !== located.courier)) {
      setLocated({ ...located, feeNaira: chargedDelivery, courier: o.deliveryCourier });
    }
    let settled = false; // Paystack can fire "close" after "success"; a paid ticket must never look cancelled
    try {
      await openPaystackModal({
        key: paystackKey,
        email: o.email,
        amount: o.totalKobo,
        ref: o.orderNumber,
        metadata: { orderId: o.orderId, orderNumber: o.orderNumber },
        onSuccess: async (reference) => {
          settled = true;
          try {
            const r = await confirmPreorderPaymentAction(reference);
            if (r.success) {
              setPaid({ lines, sub, discount: o.discount, tax: o.tax, packs: chargedPacks, delivery: chargedDelivery, total: chargedTotal });
              setLines([]);
              promo.done();
              setReceipt(r.receipt);
              setPhase("done");
              try {
                localStorage.removeItem(DRAFT_KEY);
              } catch {
                /* ignore */
              }
              return;
            }
            setPhase("build");
            setNotice({
              kind: "warning",
              title: "We couldn't confirm your payment yet",
              message: `${r.message} If money left your account please don't pay again. It usually confirms within a minute; if not, WhatsApp us with this reference: ${reference}`,
            });
          } catch {
            setPhase("build");
            setNotice({
              kind: "warning",
              title: "We couldn't confirm your payment yet",
              message: `If money left your account please don't pay again. It usually confirms within a minute; if not, WhatsApp us with this reference: ${reference}`,
            });
          }
        },
        onClose: () => {
          if (settled) return;
          setPhase("build");
          setNotice({
            kind: "warning",
            title: "Payment not completed",
            message:
              "The payment window was closed before it finished. Your ticket is saved, so you can pay whenever you're ready.",
          });
        },
      });
    } catch {
      setPhase("build");
      setNotice({
        kind: "error",
        title: "Couldn't open the payment window",
        message:
          "Check your connection and try again. Nothing has been charged.",
      });
    }
  };

  const reset = () => {
    setLines([]);
    setReceipt(null);
    setPaid(null);
    setPhase("build");
    setTried(false);
    setNudge(false);
    setLastPrinted(null);
    lastSaved.current = "";
  };

  // Paid: bring the stamp into view (pulling the ticket out on phones).
  useEffect(() => {
    if (phase !== "done") return;
    if (!window.matchMedia("(max-width: 1023px)").matches) {
      drawerRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    openTicket();
    navigator.vibrate?.([20, 60, 40]);
    const t = setTimeout(() => reveal(stampRef.current, 16), 320);
    return () => clearTimeout(t);
  }, [phase, openTicket, reveal, drawerRef]);

  // A payment problem must be seen, even if the ticket was closed.
  useEffect(() => {
    if (notice) openTicket();
  }, [notice, openTicket]);

  // Nothing left on the ticket: put the drawer away.
  useEffect(() => {
    if (open && phase === "build" && lines.length === 0) closeTicket();
  }, [open, phase, lines.length, closeTicket]);

  // The phone's one main button: take them to the next missing detail, then pay.
  const nextField = !nameOk ? nameRef : !phone ? phoneRef : !addressOk ? addressRef : !areaOk ? areaRef : null;
  const goNext = () => {
    if (!nextField) {
      handlePay();
      return;
    }
    const el = nextField.current;
    if (!el) return;
    // Address typed but not priced yet: the main button runs the search for them.
    if (nextField === addressRef && address.trim().length >= 8 && searchAddress.current) {
      reveal(el, 96);
      searchAddress.current();
      return;
    }
    if (el.value.trim()) setTried(true); // they typed something that isn't right yet: say why
    el.focus({ preventScroll: true });
    reveal(el, 96);
    if (nextField === areaRef && areas.length > 0) {
      try {
        areaRef.current?.showPicker?.(); // opens the list straight away where the phone allows it
      } catch {
        /* not allowed here: the field is focused and they can tap it */
      }
    }
  };

  // Menu grouped by category, in the order the kitchen set them.
  const groups = useMemo(() => {
    const map = new Map<string, PreorderDish[]>();
    for (const d of menu)
      map.set(d.category, [...(map.get(d.category) ?? []), d]);
    return [...map.entries()];
  }, [menu]);
  // The category buttons end with the made-to-order dishes (soups, stews, chicken), which are requested rather than added to the ticket.
  const categories = useMemo(() => [...groups.map(([c]) => c), "Made to order"], [groups]);
  const inTicketFor = (id: string) =>
    lines.filter((l) => l.dishId === id).reduce((n, l) => n + l.qty, 0);

  const foundingLeft =
    foundingSpots > 0 ? Math.max(0, foundingSpots - foundingTaken) : null;
  const isFounding =
    !!receipt?.foundingNumber &&
    (foundingSpots === 0 || receipt.foundingNumber <= foundingSpots);

  const paidLabel =
    phase !== "done" ? null : receipt?.foundingNumber ? `${isFounding ? "Founding order" : "Pre-order"} #${receipt.foundingNumber}` : "Pre-order";

  const noticeBox = notice && (
    <div role="alert" className="rounded-lg p-3 text-sm" style={{ background: "#F6DAD2", border: `1px solid ${INK_SOFT}`, color: INK }}>
      <p className="font-bold">{notice.title}</p>
      <p className="mt-1">{notice.message}</p>
    </div>
  );

  const waHref =
    receipt &&
    businessWhatsApp &&
    waLink(
      businessWhatsApp,
      customerOrderMessage({
        name: name.trim(),
        lines: receipt.lines,
        total: receipt.total,
        address: address.trim(),
        area,
        foundingNumber: isFounding ? receipt.foundingNumber : null,
        orderNumber: receipt.orderNumber,
      }),
    );

  return (
    <div
      className="theme-maroon min-h-[100dvh]"
      style={{
        background: "var(--brand-bg)",
        color: "var(--brand-on-surface)",
      }}>
      {/* ───────── hero ───────── */}
      <header className="mx-auto max-w-6xl px-5 sm:px-8 pt-5 sm:pt-10">
        <Image
          src="/assets/de-foodies-logo-trimmed.png"
          alt="De-Foodies City Hub"
          width={240}
          height={109}
          priority
          className="h-12 sm:h-14 w-auto"
        />
      </header>

      <section className="mx-auto max-w-6xl px-5 sm:px-8 pt-6 sm:pt-14 pb-4 sm:pb-8">
        <p
          className="inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs sm:text-sm font-bold uppercase tracking-widest"
          style={{
            background: "var(--brand-surface)",
            color: "var(--brand-secondary-text)",
            border: "1px solid var(--brand-outline-variant)",
          }}>
          <span
            className="pf-dot h-2 w-2 rounded-full"
            style={{ background: "var(--brand-primary)" }}
            aria-hidden="true"
          />
          {openingNote ? `Opening ${openingNote}` : "Kitchen opening soon"}
        </p>
        <h1 className="mt-5 font-heading font-black tracking-tight text-[2.6rem] leading-[1.02] sm:text-7xl max-w-3xl">
          Order before <br className="hidden sm:block" />
          we <span style={{ color: "var(--brand-primary)" }}>open.</span>
        </h1>
        <p
          className="mt-5 max-w-xl text-base sm:text-lg"
          style={{ color: "var(--brand-secondary-text)" }}>
          Tap what you want. Pay now. We bring it hot on opening day, and if we
          can&apos;t, you get every naira back.
        </p>

        {(foundingLeft !== null || foundingPerk) && (
          <div
            className="mt-6 max-w-xl rounded-2xl p-4"
            style={{
              background: "var(--brand-surface)",
              border: "1px solid var(--brand-outline-variant)",
            }}>
            {foundingPerk && (
              <p className="text-sm sm:text-base font-semibold">
                <span style={{ color: "var(--brand-primary)" }}>
                  Founding customers:{" "}
                </span>
                {foundingPerk}
              </p>
            )}
            {foundingLeft !== null && (
              <div className={foundingPerk ? "mt-3" : ""}>
                <div className="flex items-baseline justify-between text-sm font-bold">
                  <span>
                    {foundingLeft > 0
                      ? `${foundingLeft} of ${foundingSpots} founding spots left`
                      : "All founding spots are taken"}
                  </span>
                  <span style={{ color: "var(--brand-secondary-text)" }}>
                    {foundingTaken} claimed
                  </span>
                </div>
                <div
                  className="mt-2 h-2 rounded-full overflow-hidden"
                  style={{ background: "var(--brand-surface-highest)" }}
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={foundingSpots}
                  aria-valuenow={Math.min(foundingTaken, foundingSpots)}
                  aria-label="Founding spots claimed">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${Math.min(100, (foundingTaken / foundingSpots) * 100)}%`,
                      background: "var(--brand-primary)",
                    }}
                  />
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* ───────── menu + ticket ───────── */}
      <main className="mx-auto max-w-6xl px-5 sm:px-8 pb-28 grid gap-10 lg:grid-cols-[minmax(0,1fr)_400px] items-start">
        <div className="min-w-0 space-y-6 lg:space-y-12" inert={isPhone && open}>
          {categories.length > 1 && <CategoryBar categories={categories} />}
          {menu.length === 0 ? (
            <p
              className="rounded-2xl p-6 text-base"
              style={{
                background: "var(--brand-surface)",
                color: "var(--brand-secondary-text)",
              }}>
              The menu is being prepared. Check back in a moment.
            </p>
          ) : (
            groups.map(([category, dishes]) => (
              <section key={category} id={categoryId(category)} className="scroll-mt-16" aria-labelledby={`${categoryId(category)}-h`}>
                <h2
                  id={`${categoryId(category)}-h`}
                  className="mb-3 lg:mb-4 font-heading font-black text-xs sm:text-sm uppercase tracking-[0.25em]"
                  style={{ color: "var(--brand-secondary-text)" }}>
                  {category}
                </h2>
                <div className="grid gap-3 sm:gap-4 sm:grid-cols-2">
                  {dishes.map((d) => (
                    <DishCard
                      key={d.id}
                      dish={d}
                      inTicket={inTicketFor(d.id)}
                      onAdd={addToTicket}
                    />
                  ))}
                </div>
              </section>
            ))
          )}

          <MadeToOrderRequest id={categoryId("Made to order")} areas={areas} businessWhatsApp={businessWhatsApp} />

          <EventBox />
        </div>

        {/* The ticket: beside the menu on desktop, a pull-up drawer on phones */}
        {open && (
          <div className="lg:hidden fixed inset-0 z-30" style={{ background: "rgba(20,0,0,.6)", touchAction: "none" }} onClick={closeTicket} aria-hidden="true" />
        )}
        <aside
          id="ticket"
          ref={drawerRef}
          role={isPhone ? "dialog" : undefined}
          aria-modal={isPhone && open ? true : undefined}
          aria-label="Your order ticket"
          className={`pf-drawer lg:sticky lg:top-6 ${open ? "is-open" : ""} ${phase === "done" ? "is-full" : ""}`}>
          <div className="lg:hidden shrink-0" style={{ touchAction: "none" }} {...handleProps}>
            <span className="pf-zigzag pf-zigzag-up block" aria-hidden="true" />
            <div className="relative flex h-11 items-center justify-center font-mono" style={{ background: PAPER, color: INK }}>
              <span className="h-1.5 w-12 rounded-full" style={{ background: "rgba(58,10,10,.3)" }} aria-hidden="true" />
              <button type="button" onClick={closeTicket} className="absolute right-3 top-1 h-9 rounded-full border-2 px-3 text-xs font-bold" style={{ borderColor: "rgba(58,10,10,.3)" }}>
                ✕ Menu
              </button>
            </div>
          </div>
          <div ref={bodyRef} className="pf-drawer-body">
          <div
            className="pf-sheet relative"
            style={{ filter: "drop-shadow(0 18px 30px rgba(0,0,0,.35))" }}>
            <div
              className="pf-ticket relative px-5 pt-6 pb-8 font-mono"
              style={{ background: PAPER, color: INK }}>
              <div className="text-center">
                <p className="font-heading font-black text-lg tracking-widest">
                  DE-FOODIES CITY HUB
                </p>
                <p
                  className="mt-1 text-xs tracking-[0.3em]"
                  style={{ color: INK_SOFT }}>
                  PRE-ORDER TICKET
                </p>
                <p className="mt-3 text-sm font-bold">
                  {receipt?.foundingNumber
                    ? `No. ${String(receipt.foundingNumber).padStart(3, "0")}`
                    : "No. ___"}
                </p>
              </div>
              <Perf />

              {/* lines */}
              {view.lines.length === 0 ? (
                <p
                  className="py-8 text-center text-sm"
                  style={{ color: INK_SOFT }}>
                  Your ticket is empty.
                  <br />
                  Tap a dish to start it.
                </p>
              ) : (
                <ul className="space-y-3" aria-label="Your order">
                  {view.lines.map((l) => (
                    <li key={l.key} className="pf-line text-sm">
                      <div className="flex items-start justify-between gap-3">
                        <span className="font-bold leading-snug">
                          {l.title}
                          {l.mods.length > 0 && (
                            <span
                              className="block text-xs font-normal"
                              style={{ color: INK_SOFT }}>
                              {l.mods.map((m) => m.name).join(", ")}
                            </span>
                          )}
                        </span>
                        <span className="font-bold tabular-nums whitespace-nowrap">
                          {naira(l.unit * l.qty)}
                        </span>
                      </div>
                      {phase !== "done" && (
                        <div
                          className="mt-1.5 flex items-center gap-2"
                          role="group"
                          aria-label={`Quantity for ${l.title}`}>
                          <button
                            type="button"
                            onClick={() => changeQty(l.key, -1)}
                            aria-label={`Remove one ${l.title}`}
                            className="h-7 w-7 rounded-full border-2 font-black leading-none"
                            style={{ borderColor: INK }}>
                            −
                          </button>
                          <span
                            className="w-5 text-center font-bold tabular-nums"
                            aria-live="polite">
                            {l.qty}
                          </span>
                          <button
                            type="button"
                            onClick={() => changeQty(l.key, 1)}
                            aria-label={`Add one more ${l.title}`}
                            className="h-7 w-7 rounded-full border-2 font-black leading-none"
                            style={{ borderColor: INK }}>
                            +
                          </button>
                          <span
                            className="ml-1 text-xs"
                            style={{ color: INK_SOFT }}>
                            {naira(l.unit)} each
                          </span>
                        </div>
                      )}
                      {phase === "done" && (
                        <p className="text-xs" style={{ color: INK_SOFT }}>
                          {l.qty} × {naira(l.unit)}
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              )}

              {view.lines.length > 0 && (
                <>
                  <Perf />
                  <dl className="space-y-1 text-sm">
                    <Row label="Food" value={naira(view.sub)} />
                    {view.discount > 0 && <Row label="Discount" value={`−${naira(view.discount)}`} />}
                    {view.packs > 0 && <Row label="Takeaway packs" value={naira(view.packs)} />}
                    <Row label="VAT 7.5%" value={naira(view.tax)} />
                    <Row label="Delivery" value={paid || located ? naira(view.delivery) : "Search address"} />
                    <div className="flex items-baseline justify-between pt-2 text-lg font-black">
                      <dt>TOTAL</dt>
                      <dd className="tabular-nums" aria-live="polite">
                        {naira(Math.round(shownTotal * 100) / 100)}
                      </dd>
                    </div>
                  </dl>
                </>
              )}

              {/* who + where: they print onto the ticket as the person goes */}
              {lines.length > 0 && phase !== "done" && (
                <div className="mt-6 space-y-5">
                  <Perf />
                  <Field
                    label="Who's it for?"
                    error={tried && !nameOk ? "Add your name" : undefined}>
                    <input
                      ref={nameRef}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      autoComplete="name"
                      placeholder="Your name"
                      maxLength={80}
                      className={inputClass}
                      style={{ color: INK, borderColor: INK_SOFT }}
                    />
                  </Field>
                  <Field
                    label="WhatsApp number"
                    hint="We confirm your order here"
                    error={
                      (tried || whatsapp.length > 9) && !phone
                        ? "That number doesn't look right"
                        : undefined
                    }>
                    <input
                      ref={phoneRef}
                      value={whatsapp}
                      onChange={(e) => setWhatsapp(e.target.value)}
                      inputMode="tel"
                      autoComplete="tel"
                      placeholder="0803 123 4567"
                      maxLength={25}
                      className={inputClass}
                      style={{ color: INK, borderColor: INK_SOFT }}
                    />
                  </Field>

                  {contactOk && (
                    <div className="pf-line space-y-5">
                      <Perf />
                      <Field
                        label="Deliver to"
                        error={
                          tried && !addressOk
                            ? address.trim().length < 5
                              ? "Add your street and house number"
                              : "Press Search to price your delivery"
                            : undefined
                        }>
                        <AddressSearch
                          inputRef={addressRef}
                          searchRef={searchAddress}
                          value={address}
                          onChange={setAddress}
                          located={located}
                          onLocated={setLocated}
                          placeholder="House number, street, area, landmark"
                          inputClassName={inputClass}
                          inputStyle={{ color: INK, borderColor: INK_SOFT }}
                          buttonStyle={{ background: INK, color: "#FBEFE6" }}
                          tone={{ muted: INK_SOFT, error: "#9B1111", accent: INK }}
                        />
                      </Field>
                      <Field
                        label="Area"
                        error={
                          tried && !areaOk ? "Choose your area" : undefined
                        }>
                        {areas.length > 0 ? (
                          <select
                            ref={areaRef}
                            value={area}
                            onChange={(e) => setArea(e.target.value)}
                            className={`${inputClass} appearance-none`}
                            style={{ color: INK, borderColor: INK_SOFT }}>
                            <option value="">Choose your area</option>
                            {areas.map((a) => (
                              <option key={a} value={a}>
                                {a}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <input
                            ref={areaRef}
                            value={area}
                            onChange={(e) => setArea(e.target.value)}
                            placeholder="Neighbourhood or town"
                            maxLength={80}
                            className={inputClass}
                            style={{ color: INK, borderColor: INK_SOFT }}
                          />
                        )}
                      </Field>
                      {showEmail ? (
                        <Field label="Email for your receipt" hint="optional">
                          <input
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            type="email"
                            autoComplete="email"
                            placeholder="you@example.com"
                            className={inputClass}
                            style={{ color: INK, borderColor: INK_SOFT }}
                          />
                        </Field>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setShowEmail(true)}
                          className="text-xs font-bold underline underline-offset-2"
                          style={{ color: INK_SOFT }}>
                          + Add an email for the receipt (optional)
                        </button>
                      )}
                    </div>
                  )}

                  {contactOk && <PromoField promo={promo} inputClassName={inputClass} tone={{ ink: INK, muted: INK_SOFT, error: "#9B1111", good: "#2F5D1E" }} />}

                  {noticeBox && <div className="hidden lg:block">{noticeBox}</div>}

                  <button
                    type="button"
                    onClick={handlePay}
                    disabled={phase === "paying"}
                    className="hidden lg:block w-full h-14 rounded-xl font-heading font-black text-base transition-transform active:scale-[0.98] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#F29F05]"
                    style={{ background: "#590202", color: "#FBEFE6" }}>
                    {phase === "paying"
                      ? "Opening secure payment…"
                      : canPay
                        ? `Pay ${naira(total)} · stamp my order`
                        : `Pay ${naira(total)}`}
                  </button>
                  <p
                    className="text-xs leading-relaxed text-center"
                    style={{ color: INK_SOFT }}>
                    Secure payment by Paystack. Full refund if we can&apos;t
                    deliver your order. By paying you agree we may message you
                    on WhatsApp about it.
                  </p>
                </div>
              )}

              {/* after payment */}
              {phase === "done" && receipt && (
                <div className="mt-6 space-y-5">
                  <Perf />
                  <div ref={stampRef}>
                  {nudge && (
                    <p role="status" className="mb-4 rounded-lg p-3 text-sm font-bold" style={{ background: "#F6DAD2" }}>
                      This order is already paid. Tap “Start another order” below to add more.
                    </p>
                  )}
                  <div
                    className="pf-stamp mx-auto w-fit text-center rounded-xl border-[5px] px-6 py-3"
                    style={{ borderColor: "#590202", color: "#590202" }}>
                    <p className="font-heading font-black text-4xl tracking-widest">
                      PAID
                    </p>
                    <p className="text-xs font-bold tracking-widest">
                      {isFounding
                        ? `FOUNDING ORDER #${receipt.foundingNumber}`
                        : receipt.foundingNumber
                          ? `PRE-ORDER #${receipt.foundingNumber}`
                          : "PRE-ORDER"}
                    </p>
                  </div>
                  </div>
                  <p className="text-sm text-center font-semibold">
                    Thank you, {name.trim().split(/\s+/)[0]}. We&apos;ll message
                    you on WhatsApp before we leave the kitchen on opening day.
                  </p>

                  <ol
                    className="space-y-2 text-sm"
                    aria-label="What happens next">
                    {[
                      { t: "Order confirmed", on: true },
                      { t: "Preparing", on: false },
                      { t: "On the way", on: false },
                      { t: "Delivered", on: false },
                    ].map((s) => (
                      <li
                        key={s.t}
                        className="flex items-center gap-3"
                        style={{ opacity: s.on ? 1 : 0.5 }}>
                        <span
                          className="h-4 w-4 rounded-full border-2 flex items-center justify-center"
                          style={{
                            borderColor: INK,
                            background: s.on ? INK : "transparent",
                          }}
                          aria-hidden="true"
                        />
                        <span className={s.on ? "font-bold" : ""}>{s.t}</span>
                        {!s.on && (
                          <span className="text-xs" style={{ color: INK_SOFT }}>
                            {s.t === "Preparing" ? "from opening day" : ""}
                          </span>
                        )}
                      </li>
                    ))}
                  </ol>

                  <div className="space-y-3">
                    {waHref && (
                      <a
                        href={waHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex h-14 items-center justify-center rounded-xl font-heading font-black text-base"
                        style={{ background: "#590202", color: "#FBEFE6" }}>
                        Send my order on WhatsApp
                      </a>
                    )}
                    <a
                      href={waLink(
                        null,
                        shareMessage(
                          siteUrl,
                          isFounding ? receipt.foundingNumber : null,
                        ),
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex h-12 items-center justify-center rounded-xl border-2 font-heading font-bold text-sm"
                      style={{ borderColor: INK }}>
                      Tell your friends on WhatsApp
                    </a>
                    <button
                      type="button"
                      onClick={reset}
                      className="w-full text-xs font-bold underline underline-offset-2"
                      style={{ color: INK_SOFT }}>
                      Start another order
                    </button>
                  </div>
                </div>
              )}
            </div>
            <div className="pf-zigzag hidden lg:block" aria-hidden="true" />
          </div>
          </div>

          {lines.length > 0 && phase !== "done" && (
            <div className="lg:hidden shrink-0 space-y-2 border-t-2 border-dashed px-5 pt-3 pf-peek-pad font-mono" style={{ background: PAPER, borderColor: "rgba(58,10,10,.3)" }}>
              {noticeBox}
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault() /* keeps the keyboard up between fields */}
                onClick={goNext}
                disabled={phase === "paying"}
                className="w-full h-14 rounded-xl font-heading font-black text-base transition-transform active:scale-[0.98] disabled:opacity-60"
                style={{ background: "#590202", color: "#FBEFE6" }}>
                {phase === "paying" ? "Opening secure payment…" : !nextField ? `Pay ${naira(total)} · stamp my order` : `${nextField === areaRef ? "Choose your area" : nextField === addressRef && address.trim().length >= 8 ? "Search my address" : "Continue"} · ${naira(total)}`}
              </button>
            </div>
          )}
        </aside>
      </main>

      <footer
        className="mx-auto max-w-6xl px-5 sm:px-8 pb-28 lg:pb-12 text-sm"
        style={{ color: "var(--brand-secondary-text)" }}>
        © {new Date().getFullYear()} De-Foodies City Hub. Authentic Nigerian
        food, delivered.
      </footer>

      {/* phone: the receipt peeks from the bottom and prints each dish as it is added */}
      {!open && (count > 0 || phase === "done") && (
        <TicketPeek count={count} total={total} lastPrinted={lastPrinted} paidLabel={paidLabel} onOpen={openTicket} />
      )}
      <p className="sr-only" role="status">
        {lastPrinted && count > 0 ? `Added ${lastPrinted.title}. Total ${naira(total)}.` : ""}
      </p>
    </div>
  );
}

function Perf() {
  return (
    <div
      className="my-4 border-t-2 border-dashed"
      style={{ borderColor: "rgba(58,10,10,.3)" }}
      aria-hidden="true"
    />
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between">
      <dt style={{ color: INK_SOFT }}>{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  );
}

function Field({
  label,
  hint,
  error,
  children,
}: {
  label: string;
  hint?: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span
        className="flex items-baseline justify-between text-[11px] font-bold uppercase tracking-[0.2em]"
        style={{ color: INK_SOFT }}>
        {label}
        {hint && (
          <span className="normal-case tracking-normal font-normal">
            {hint}
          </span>
        )}
      </span>
      {children}
      {error && (
        <span
          role="alert"
          className="mt-1 block text-xs font-bold"
          style={{ color: "#9B1111" }}>
          {error}
        </span>
      )}
    </label>
  );
}

/** "Planning a wedding or office lunch?" Catering enquiries are worth more than a plate of jollof. */
function EventBox() {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [note, setNote] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setState("sending");
    const r = await saveEventLeadAction({
      name,
      whatsapp,
      note: note || undefined,
    }).catch(() => null);
    if (r && r.ok) setState("sent");
    else {
      setState("idle");
      setError(
        r && !r.ok ? r.error : "Something went wrong. Please try again.",
      );
    }
  };

  const field =
    "w-full h-11 rounded-xl px-3 text-base bg-transparent focus:outline-none focus:ring-2 focus:ring-[var(--brand-primary)]";
  const fieldStyle = {
    border: "1px solid var(--brand-outline)",
    color: "var(--brand-on-surface)",
  };

  return (
    <section
      className="rounded-2xl p-5 sm:p-6"
      style={{
        background: "var(--brand-surface)",
        border: "1px solid var(--brand-outline-variant)",
      }}>
      <h2 className="font-heading font-black text-xl">Feeding a crowd?</h2>
      <p
        className="mt-1 text-sm sm:text-base"
        style={{ color: "var(--brand-secondary-text)" }}>
        Weddings, birthdays, office lunches. Tell us what you&apos;re planning
        and we&apos;ll message you.{" "}
        <Link href="/catering" className="font-semibold underline underline-offset-4" style={{ color: "var(--brand-primary)" }}>
          See our catering
        </Link>
      </p>
      {state === "sent" ? (
        <p
          role="status"
          className="mt-4 font-bold"
          style={{ color: "var(--brand-success)" }}>
          Got it. We&apos;ll message you on WhatsApp.
        </p>
      ) : !open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="mt-4 h-11 px-5 rounded-xl font-heading font-bold text-sm"
          style={{
            background: "var(--brand-primary)",
            color: "var(--brand-on-primary)",
          }}>
          Plan an event
        </button>
      ) : (
        <form onSubmit={submit} className="mt-4 grid gap-3 sm:grid-cols-2">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Your name"
            aria-label="Your name"
            autoComplete="name"
            required
            className={field}
            style={fieldStyle}
          />
          <input
            value={whatsapp}
            onChange={(e) => setWhatsapp(e.target.value)}
            placeholder="WhatsApp number"
            aria-label="WhatsApp number"
            inputMode="tel"
            autoComplete="tel"
            required
            className={field}
            style={fieldStyle}
          />
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="What's the event, and roughly how many people?"
            aria-label="About your event"
            maxLength={500}
            className={`${field} sm:col-span-2`}
            style={fieldStyle}
          />
          {error && (
            <p
              role="alert"
              className="sm:col-span-2 text-sm font-semibold"
              style={{ color: "var(--brand-warning)" }}>
              {error}
            </p>
          )}
          <button
            type="submit"
            disabled={state === "sending"}
            className="sm:col-span-2 h-11 rounded-xl font-heading font-bold text-sm disabled:opacity-60"
            style={{
              background: "var(--brand-primary)",
              color: "var(--brand-on-primary)",
            }}>
            {state === "sending" ? "Sending…" : "Send"}
          </button>
        </form>
      )}
    </section>
  );
}
