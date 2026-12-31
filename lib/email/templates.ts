/**
 * Customer emails: welcome, order confirmed (with a first-order version), status updates and the thank-you.
 *
 * Pure functions: data in, { subject, html, text } out. No database, no sending, so they're easy to test and
 * preview. Email clients are old-fashioned, so the HTML is table-based with inline styles only, and every email
 * has a plain-text version.
 */

import { PREP_RANGE } from "../prep-time";

export type FulfillmentKind = "DELIVERY" | "PICKUP" | "DINE_IN";

export interface EmailOrderItem {
  name: string;
  quantity: number;
  /** Price for the whole line (unit price with extras × quantity), in naira */
  lineTotal: number;
  /** Choices and extras, e.g. ["Jollof Rice", "Chicken Thigh"] */
  details: string[];
}

export interface EmailOrder {
  orderNumber: string;
  customerName: string;
  fulfillmentType: FulfillmentKind;
  items: EmailOrderItem[];
  subtotal: number;
  /** Taken off the food by a promo or referral code */
  discount?: number;
  promoCode?: string | null;
  tax: number;
  /** Takeaway packs (0 for dine-in and older orders) */
  packFee: number;
  deliveryFee: number;
  total: number;
  /** Delivery address, for delivery orders */
  address: string | null;
  branchName: string;
  branchAddress: string | null;
  /** Live tracking page. Null for guest orders (the page needs an account), then we point to WhatsApp instead. */
  trackUrl: string | null;
  whatsappUrl: string | null;
  /** A photo of the first dish, absolute URL */
  imageUrl: string | null;
  /** A pre-order held for opening day */
  isPreorder: boolean;
  /** The customer chose to have it cooked later: "Saturday at 10am". Null = cooked straight away. */
  scheduledText?: string | null;
}

export interface Rendered {
  subject: string;
  html: string;
  text: string;
}

export interface Site {
  url: string;
  logoUrl: string;
  whatsappUrl: string | null;
}

// ───────────────────────────── brand ─────────────────────────────

const C = {
  page: "#1A0505",
  card: "#2A0A09",
  cardHigh: "#3A1210",
  border: "#4E1C18",
  text: "#FBEFE6",
  muted: "#D9BBAE",
  faint: "#A88A7E",
  amber: "#F29F05",
  onAmber: "#2A0505",
  green: "#5FD38D",
};
const HEAD = "Montserrat,'Segoe UI',Arial,sans-serif";
const BODY = "Inter,'Segoe UI',Arial,sans-serif";

// ───────────────────────────── helpers ─────────────────────────────

export const esc = (s: string | null | undefined) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export const naira = (n: number) => `₦${n.toLocaleString("en-NG", { maximumFractionDigits: 2 })}`;

/** "Ada Obi" → "Ada" */
export const firstName = (name: string | null | undefined) => (name ?? "").trim().split(/\s+/)[0] || "there";

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function button(href: string, label: string, solid = true) {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 0"><tr><td align="center" style="border-radius:12px;${
    solid ? `background:${C.amber};` : `border:1px solid ${C.amber};`
  }"><a href="${esc(href)}" style="display:block;padding:15px 20px;font-family:${BODY};font-size:15px;font-weight:700;letter-spacing:.3px;color:${solid ? C.onAmber : C.amber};text-decoration:none">${esc(label)}</a></td></tr></table>`;
}

function pill(label: string, tone: "amber" | "dark" = "dark") {
  const style = tone === "amber" ? `background:${C.amber};color:${C.onAmber}` : `background:${C.cardHigh};color:${C.text};border:1px solid ${C.border}`;
  return `<span style="display:inline-block;padding:7px 14px;border-radius:999px;font-family:${BODY};font-size:12px;font-weight:700;letter-spacing:.4px;${style}">${esc(label)}</span>`;
}

function box(inner: string, pad = 22) {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.card};border:1px solid ${C.border};border-radius:16px"><tr><td style="padding:${pad}px">${inner}</td></tr></table>`;
}

const label = (t: string) =>
  `<p style="margin:0 0 8px;font-family:${BODY};font-size:11px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;color:${C.amber}">${esc(t)}</p>`;

const gap = (h = 16) => `<div style="height:${h}px;line-height:${h}px;font-size:1px">&nbsp;</div>`;

/** Two boxes side by side (stack nicely enough on phones at this width). */
function twoUp(a: string, b: string) {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td width="50%" valign="top" style="padding-right:6px">${a}</td><td width="50%" valign="top" style="padding-left:6px">${b}</td></tr></table>`;
}

/** The progress bar's steps. `also` lists statuses shown as that step (a delivery that's packed is still "Preparing"). */
const STEPS: Record<FulfillmentKind, { key: string; label: string; also?: string[] }[]> = {
  DELIVERY: [
    { key: "CONFIRMED", label: "Confirmed" },
    { key: "PREPARING", label: "Preparing", also: ["READY"] },
    { key: "OUT_FOR_DELIVERY", label: "On the way" },
    { key: "DELIVERED", label: "Delivered" },
  ],
  PICKUP: [
    { key: "CONFIRMED", label: "Confirmed" },
    { key: "PREPARING", label: "Preparing" },
    { key: "READY", label: "Ready" },
    { key: "DELIVERED", label: "Collected" },
  ],
  DINE_IN: [
    { key: "CONFIRMED", label: "Confirmed" },
    { key: "PREPARING", label: "Preparing" },
    { key: "DELIVERED", label: "Served" },
  ],
};

/** Progress bars with labels, like the tracking page. */
function stepper(kind: FulfillmentKind, status: string, onAmber = false) {
  const steps = STEPS[kind];
  const at = Math.max(0, steps.findIndex((s) => s.key === status || s.also?.includes(status)));
  const done = onAmber ? C.onAmber : C.amber;
  const todo = onAmber ? "rgba(42,5,5,.2)" : C.border;
  const cells = steps
    .map((s, i) => {
      const reached = i <= at;
      const color = onAmber ? (reached ? C.onAmber : "rgba(42,5,5,.55)") : reached ? C.text : C.faint;
      return `<td valign="top" style="padding:0 3px"><div style="height:5px;border-radius:3px;background:${reached ? done : todo}"></div><p style="margin:8px 0 0;font-family:${BODY};font-size:11px;line-height:1.3;font-weight:${i === at ? 800 : 600};text-align:center;color:${color}">${esc(s.label)}</p></td>`;
    })
    .join("");
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="table-layout:fixed"><tr>${cells}</tr></table>`;
}

const discountLabel = (o: EmailOrder) => (o.promoCode ? `Discount (${o.promoCode})` : "Discount");

function receipt(o: EmailOrder, title = "Order receipt") {
  const count = o.items.reduce((n, i) => n + i.quantity, 0);
  const rows = o.items
    .map(
      (i) => `<tr><td valign="top" style="padding:10px 0;font-family:${BODY}">
        <p style="margin:0;font-size:15px;color:${C.text}">${i.quantity} × ${esc(i.name)}</p>
        ${i.details.length ? `<p style="margin:3px 0 0;font-size:12px;color:${C.muted}">${esc(i.details.join(" · "))}</p>` : ""}
      </td><td valign="top" align="right" style="padding:10px 0 10px 12px;font-family:${BODY};font-size:15px;color:${C.text};white-space:nowrap">${naira(i.lineTotal)}</td></tr>`
    )
    .join("");
  const line = (k: string, v: string) =>
    `<tr><td style="padding:5px 0;font-family:${BODY};font-size:14px;color:${C.muted}">${k}</td><td align="right" style="padding:5px 0;font-family:${BODY};font-size:14px;color:${C.muted}">${v}</td></tr>`;
  return box(`
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
      <tr><td style="font-family:${HEAD};font-size:20px;font-weight:700;color:${C.text}">${esc(title)}</td>
          <td align="right" style="font-family:${BODY};font-size:12px;font-weight:700;color:${C.muted}">${plural(count, "item")}</td></tr>
    </table>
    <div style="height:1px;background:${C.border};margin:14px 0 4px"></div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rows}</table>
    <div style="height:1px;background:${C.border};margin:8px 0"></div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
      ${line("Subtotal", naira(o.subtotal))}
      ${o.discount ? line(esc(discountLabel(o)), `−${naira(o.discount)}`) : ""}
      ${o.packFee > 0 ? line("Takeaway packs", naira(o.packFee)) : ""}
      ${line("VAT (7.5%)", naira(o.tax))}
      ${o.fulfillmentType === "DELIVERY" ? line("Delivery", naira(o.deliveryFee)) : ""}
    </table>
    <div style="height:1px;background:${C.border};margin:8px 0 12px"></div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
      <td style="font-family:${HEAD};font-size:20px;font-weight:700;color:${C.text}">Total paid</td>
      <td align="right" style="font-family:${HEAD};font-size:24px;font-weight:800;color:${C.amber}">${naira(o.total)}</td>
    </tr></table>`);
}

function whereBoxes(o: EmailOrder) {
  const place =
    o.fulfillmentType === "DELIVERY"
      ? box(`${label("Delivering to")}<p style="margin:0;font-family:${BODY};font-size:14px;line-height:1.5;color:${C.text}">${esc(o.address || "Your address")}</p>`, 18)
      : box(
          `${label(o.fulfillmentType === "PICKUP" ? "Collect from" : "Table order")}<p style="margin:0;font-family:${BODY};font-size:14px;line-height:1.5;color:${C.text}">${esc(o.branchName)}${
            o.branchAddress ? `<br><span style="color:${C.muted}">${esc(o.branchAddress)}</span>` : ""
          }</p>`,
          18
        );
  const kitchen = box(`${label("Your kitchen")}<p style="margin:0;font-family:${BODY};font-size:14px;line-height:1.5;color:${C.text}">${esc(o.branchName)}</p>`, 18);
  return twoUp(place, kitchen);
}

/** The tracking button, or WhatsApp for guests (the tracking page needs an account). */
function trackButton(o: EmailOrder, labelText = "Track your order", solid = true) {
  if (o.trackUrl) return button(o.trackUrl, labelText, solid);
  if (o.whatsappUrl) return button(o.whatsappUrl, "Ask about your order on WhatsApp", solid);
  return "";
}

function layout(site: Site, opts: { preheader: string; badge?: string; body: string }) {
  const help = site.whatsappUrl
    ? `Questions about your order? <a href="${esc(site.whatsappUrl)}" style="color:${C.amber};text-decoration:underline">Message us on WhatsApp</a> or just reply to this email.`
    : "Questions about your order? Just reply to this email.";
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark light"><meta name="supported-color-schemes" content="dark light"><title>De-Foodies City Hub</title></head>
<body style="margin:0;padding:0;background:${C.page}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${C.page}">${esc(opts.preheader)}&#8204;&nbsp;&#8204;&nbsp;&#8204;&nbsp;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.page}"><tr><td align="center" style="padding:28px 12px">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:${C.card};border:1px solid ${C.border};border-radius:20px;overflow:hidden">
    <tr><td style="padding:22px 28px;border-bottom:1px solid ${C.border}">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
        <td><a href="${esc(site.url)}" style="text-decoration:none"><img src="${esc(site.logoUrl)}" alt="De-Foodies City Hub" height="44" style="display:block;height:44px;width:auto;border:0;font-family:${HEAD};font-size:20px;font-weight:800;color:${C.text}"></a></td>
        <td align="right">${opts.badge ?? ""}</td>
      </tr></table>
    </td></tr>
    ${opts.body}
    <tr><td style="padding:22px 28px;border-top:1px solid ${C.border};text-align:center;font-family:${BODY}">
      <p style="margin:0;font-size:14px;line-height:1.6;color:${C.muted}">${help}</p>
      <p style="margin:10px 0 0;font-size:12px;color:${C.faint}">© ${new Date().getFullYear()} De-Foodies City Hub · Authentic Nigerian food, delivered fresh in Lagos</p>
    </td></tr>
  </table>
</td></tr></table>
</body></html>`;
}

/** The amber band at the top of the welcome and confirmation emails. */
function hero(opts: { kicker?: string; title: string; lead: string; extra?: string }) {
  return `<tr><td style="background:${C.amber};padding:30px 28px">
    ${opts.kicker ? `<span style="display:inline-block;padding:6px 12px;border-radius:999px;background:rgba(42,5,5,.12);font-family:${BODY};font-size:12px;font-weight:700;letter-spacing:.4px;color:${C.onAmber}">${esc(opts.kicker)}</span>` : ""}
    <h1 style="margin:${opts.kicker ? 16 : 0}px 0 10px;font-family:${HEAD};font-size:30px;line-height:1.2;font-weight:800;color:${C.onAmber}">${esc(opts.title)}</h1>
    <p style="margin:0;font-family:${BODY};font-size:15px;line-height:1.6;color:${C.onAmber}">${esc(opts.lead)}</p>
    ${opts.extra ?? ""}
  </td></tr>`;
}

const section = (inner: string) => `<tr><td style="padding:24px 28px 8px">${inner}</td></tr>`;

const itemsText = (o: EmailOrder) =>
  o.items.map((i) => `- ${i.quantity} x ${i.name}${i.details.length ? ` (${i.details.join(", ")})` : ""}: ${naira(i.lineTotal)}`).join("\n");

const footerText = (site: Site) =>
  `\n\nQuestions? ${site.whatsappUrl ? `WhatsApp us: ${site.whatsappUrl}, or reply` : "Reply"} to this email.\nDe-Foodies City Hub`;

// ───────────────────────────── 1. welcome ─────────────────────────────

/** The live first-order promo code, when there is one: shown in the welcome email with a link that applies it. */
export interface EmailFirstOrderOffer {
  code: string;
  description: string;
  endsLabel: string | null;
}

export function welcomeEmail(site: Site, user: { name: string | null }, offer: EmailFirstOrderOffer | null = null): Rendered {
  const name = firstName(user.name);
  const perks = [
    ["Order in minutes", "Rice, swallow, soups, stews and proteins, cooked fresh when you order."],
    ["Pay securely", "Card, bank transfer or USSD with Paystack. We never see your card."],
    ["Track it live", "Follow your order from our kitchen to your door."],
  ];
  const list = perks
    .map(
      ([t, d]) =>
        `<tr><td valign="top" style="padding:8px 12px 8px 0;font-family:${BODY};font-size:16px;color:${C.amber}">✓</td><td style="padding:8px 0;font-family:${BODY}"><p style="margin:0;font-size:15px;font-weight:700;color:${C.text}">${t}</p><p style="margin:2px 0 0;font-size:13px;line-height:1.5;color:${C.muted}">${d}</p></td></tr>`
    )
    .join("");
  const html = layout(site, {
    preheader: "Your account is ready. Here's how ordering works.",
    badge: pill("Welcome"),
    body: `${hero({
      kicker: "Your account is ready",
      title: `Welcome to De-Foodies, ${name}!`,
      lead: "Home-style Nigerian food from our kitchen in Lagos, delivered fresh to your door. We're glad you're here.",
    })}
    ${offer ? section(box(`${label("Your first order offer")}<p style="margin:0;text-align:center;font-family:${HEAD};font-size:20px;font-weight:700;color:${C.text}">${esc(offer.description)}</p>${codeChip(offer.code)}<p style="margin:0 0 12px;text-align:center;font-family:${BODY};font-size:13px;color:${C.muted}">${offer.endsLabel ? `Ends ${esc(offer.endsLabel)}. ` : ""}Only for your first order.</p>${button(`${site.url}/?code=${encodeURIComponent(offer.code)}`, "Order with my code")}`)) : ""}
    ${section(box(`<p style="margin:0 0 6px;font-family:${HEAD};font-size:20px;font-weight:700;color:${C.text}">What you can do</p><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${list}</table>`))}
    ${section(`${button(site.url, "See today's menu")}${gap(10)}${button(`${site.url}/soups`, "Order soup, stew or chicken", false)}`)}
    ${section(gap(4))}`,
  });
  return {
    subject: `Welcome to De-Foodies City Hub, ${name}`,
    html,
    text: `Welcome to De-Foodies, ${name}!\n\nYour account is ready. Order home-style Nigerian food, pay securely with Paystack and track your delivery live.${
      offer ? `\n\nYour first order offer: ${offer.description}. Use code ${offer.code}${offer.endsLabel ? ` (ends ${offer.endsLabel})` : ""}. Only for your first order.\nOrder with it: ${site.url}/?code=${encodeURIComponent(offer.code)}` : ""
    }\n\nSee today's menu: ${site.url}${footerText(site)}`,
  };
}

// ───────────────────────────── 2. order confirmed / first order ─────────────────────────────

export function orderConfirmedEmail(site: Site, o: EmailOrder, opts: { firstOrder: boolean }): Rendered {
  const name = firstName(o.customerName);
  const title = o.isPreorder
    ? "Your pre-order is confirmed!"
    : opts.firstOrder
      ? "Your first order is confirmed! We're on it."
      : "Order confirmed. We're on it!";
  const lead = o.isPreorder
    ? `Thanks, ${name}. Your payment is in and your food is reserved. We'll start cooking when we open and keep you posted at every step.`
    : o.scheduledText
      ? `Thanks, ${name}. Your order is booked at our ${o.branchName} kitchen. We'll start cooking it ${o.scheduledText}, and it's ready about ${PREP_RANGE} later. We'll email you as it moves along.`
      : opts.firstOrder
      ? `Welcome to De-Foodies, ${name}. Our kitchen has your order and will cook it fresh. Expect it in ${PREP_RANGE}. We'll email you as it moves along.`
      : `Thanks, ${name}. Our kitchen has your order and will cook it fresh. Expect it in ${PREP_RANGE}. We'll email you as it moves along.`;
  const html = layout(site, {
    preheader: `Order #${o.orderNumber} · ${naira(o.total)} paid`,
    badge: pill(`Order #${o.orderNumber}`),
    body: `${hero({
      kicker: o.isPreorder ? "Pre-order" : opts.firstOrder ? "First order welcome" : undefined,
      title,
      lead,
      extra: o.isPreorder ? "" : `<div style="margin-top:22px;padding:16px 12px 12px;border-radius:14px;background:rgba(42,5,5,.08)">${stepper(o.fulfillmentType, "CONFIRMED", true)}</div>`,
    })}
    ${section(receipt(o))}
    ${section(whereBoxes(o))}
    ${section(`${trackButton(o)}${gap(8)}`)}`,
  });
  return {
    subject: o.isPreorder
      ? `Pre-order #${o.orderNumber} confirmed`
      : opts.firstOrder
        ? `Your first De-Foodies order is confirmed (#${o.orderNumber})`
        : `Order #${o.orderNumber} confirmed: we're on it`,
    html,
    text: `${title}\n\n${lead}\n\nOrder #${o.orderNumber}\n${itemsText(o)}\nSubtotal: ${naira(o.subtotal)}${o.discount ? `\n${discountLabel(o)}: −${naira(o.discount)}` : ""}${o.packFee > 0 ? `\nTakeaway packs: ${naira(o.packFee)}` : ""}\nVAT: ${naira(o.tax)}${
      o.fulfillmentType === "DELIVERY" ? `\nDelivery: ${naira(o.deliveryFee)}` : ""
    }\nTotal paid: ${naira(o.total)}${o.trackUrl ? `\n\nTrack your order: ${o.trackUrl}` : ""}${footerText(site)}`,
  };
}

// ───────────────────────────── 3. status update ─────────────────────────────

export type UpdateStatus = "PREPARING" | "READY" | "OUT_FOR_DELIVERY";

export interface StatusExtras {
  /** Minutes until ready (preparing) or until it arrives (on the way) */
  etaMinutes?: number | null;
  /** What is left of the 45–60 mins ("12–27 mins", "almost ready"), for the preparing email */
  readyText?: string | null;
  rider?: { name: string | null; phone: string | null; company: string | null } | null;
}

function statusCopy(o: EmailOrder, status: UpdateStatus, x: StatusExtras) {
  const eta = x.etaMinutes ? Math.max(5, Math.round(x.etaMinutes / 5) * 5) : null;
  switch (status) {
    case "PREPARING":
      return {
        badge: x.readyText ? (x.readyText === "almost ready" ? "Almost ready" : `Ready in ${x.readyText}`) : eta ? `Ready in ~${eta} mins` : "Being prepared",
        title: "Your food is being prepared",
        lead: `Our kitchen team at ${o.branchName} is cooking your order fresh right now.`,
        subject: `Order #${o.orderNumber} is being prepared`,
      };
    case "READY":
      return o.fulfillmentType === "PICKUP"
        ? {
            badge: "Ready to collect",
            title: "Your order is ready to collect",
            lead: `Come to ${o.branchName}${o.branchAddress ? `, ${o.branchAddress}` : ""} and give us order number #${o.orderNumber}.`,
            subject: `Order #${o.orderNumber} is ready to collect`,
          }
        : {
            badge: "Packed",
            title: "Packed and waiting for the rider",
            lead: "Your food is packed hot and sealed. A rider is coming to the kitchen to pick it up.",
            subject: `Order #${o.orderNumber} is packed`,
          };
    case "OUT_FOR_DELIVERY":
      return {
        badge: "Out for delivery",
        title: eta ? `Arriving in about ${eta} mins` : "Your order is on the way",
        lead: "Your order has left the kitchen and is on its way to you. Please keep your phone close so the rider can reach you.",
        subject: `Order #${o.orderNumber} is on the way`,
      };
  }
}

export function orderStatusEmail(site: Site, o: EmailOrder, status: UpdateStatus, x: StatusExtras = {}): Rendered {
  const c = statusCopy(o, status, x);
  const top = o.imageUrl
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.card};border:1px solid ${C.border};border-radius:16px;overflow:hidden"><tr>
        <td width="42%" valign="top" style="background:${C.cardHigh} url('${esc(o.imageUrl)}') center / cover no-repeat;min-height:200px"><img src="${esc(o.imageUrl)}" alt="" width="240" style="display:block;width:100%;height:auto;border:0;opacity:0"></td>
        <td valign="top" style="padding:22px">
          <p style="margin:0 0 8px;font-family:${BODY};font-size:12px;font-weight:700;letter-spacing:1px;color:${C.amber}">ORDER #${esc(o.orderNumber)}</p>
          <h1 style="margin:0 0 10px;font-family:${HEAD};font-size:24px;line-height:1.25;font-weight:800;color:${C.text}">${esc(c.title)}</h1>
          <p style="margin:0;font-family:${BODY};font-size:14px;line-height:1.6;color:${C.muted}">${esc(c.lead)}</p>
        </td></tr>
        <tr><td colspan="2" style="padding:18px 22px 20px;border-top:1px solid ${C.border}">${stepper(o.fulfillmentType, status)}</td></tr></table>`
    : box(`<p style="margin:0 0 8px;font-family:${BODY};font-size:12px;font-weight:700;letter-spacing:1px;color:${C.amber}">ORDER #${esc(o.orderNumber)}</p>
        <h1 style="margin:0 0 10px;font-family:${HEAD};font-size:28px;line-height:1.2;font-weight:800;color:${C.text}">${esc(c.title)}</h1>
        <p style="margin:0 0 20px;font-family:${BODY};font-size:15px;line-height:1.6;color:${C.muted}">${esc(c.lead)}</p>${stepper(o.fulfillmentType, status)}`);

  const r = x.rider;
  const riderBox =
    status === "OUT_FOR_DELIVERY" && r && (r.name || r.phone)
      ? box(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
          <td>${label("Your delivery rider")}<p style="margin:0;font-family:${HEAD};font-size:20px;font-weight:700;color:${C.text}">${esc(r.name || "Your rider")}</p>${
            r.company ? `<p style="margin:4px 0 0;font-family:${BODY};font-size:13px;color:${C.muted}">${esc(r.company)}</p>` : ""
          }</td>
          ${
            r.phone
              ? `<td align="right" valign="middle"><a href="tel:${esc(r.phone.replace(/[^\d+]/g, ""))}" style="display:inline-block;padding:12px 18px;border-radius:12px;background:${C.cardHigh};border:1px solid ${C.border};font-family:${BODY};font-size:14px;font-weight:700;color:${C.text};text-decoration:none">📞 Call</a></td>`
              : ""
          }</tr></table>`)
      : "";

  const cooking = box(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
      <td style="font-family:${HEAD};font-size:20px;font-weight:700;color:${C.text}">${status === "PREPARING" ? "What's cooking" : "In your order"}</td>
      <td align="right" style="font-family:${BODY};font-size:12px;font-weight:700;letter-spacing:1px;color:${C.muted}">${plural(o.items.reduce((n, i) => n + i.quantity, 0), "ITEM", "ITEMS")}</td></tr></table>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:10px">${o.items
        .map(
          (i, n) =>
            `<tr><td style="padding:12px 0;${n ? `border-top:1px solid ${C.border};` : ""}font-family:${BODY};font-size:15px;color:${C.text}"><span style="color:${C.amber}">✓</span>&nbsp; ${esc(i.name)}${
              i.details.length ? `<span style="display:block;margin:3px 0 0 22px;font-size:12px;color:${C.muted}">${esc(i.details.join(" · "))}</span>` : ""
            }</td><td align="right" style="padding:12px 0;${n ? `border-top:1px solid ${C.border};` : ""}font-family:${BODY};font-size:13px;font-weight:700;color:${C.muted}">× ${i.quantity}</td></tr>`
        )
        .join("")}</table>`);

  const html = layout(site, {
    preheader: c.lead,
    badge: pill(c.badge, "amber"),
    body: `${section(top)}
      ${riderBox ? section(riderBox) : ""}
      ${section(cooking)}
      ${section(whereBoxes(o))}
      ${section(`${trackButton(o, status === "OUT_FOR_DELIVERY" ? "Track your rider live" : "View live status", status === "OUT_FOR_DELIVERY")}${gap(8)}`)}`,
  });
  return {
    subject: c.subject,
    html,
    text: `${c.title}\n\n${c.lead}${r && status === "OUT_FOR_DELIVERY" && (r.name || r.phone) ? `\n\nYour rider: ${[r.name, r.phone].filter(Boolean).join(", ")}` : ""}\n\nOrder #${o.orderNumber}\n${itemsText(o)}${
      o.trackUrl ? `\n\nLive status: ${o.trackUrl}` : ""
    }${footerText(site)}`,
  };
}

// ───────────────────────────── 4. thank you ─────────────────────────────

/** The "give ₦500, get ₦500" offer shown under a thank-you email */
export interface EmailReferral {
  code: string;
  link: string;
  friendAmount: number;
  rewardAmount: number;
  minOrder: number;
}

const codeChip = (code: string) =>
  `<p style="margin:14px 0;text-align:center"><span style="display:inline-block;padding:12px 22px;border:2px dashed ${C.amber};border-radius:12px;font-family:${HEAD};font-size:24px;font-weight:800;letter-spacing:3px;color:${C.amber}">${esc(code)}</span></p>`;

function referralBox(r: EmailReferral) {
  const share = `https://wa.me/?text=${encodeURIComponent(`I order my food from De-Foodies City Hub. Get ${naira(r.friendAmount)} off your first order with my code ${r.code}: ${r.link}`)}`;
  return section(
    box(`<p style="margin:0;text-align:center;font-family:${HEAD};font-size:22px;font-weight:700;color:${C.text}">Give ${naira(r.friendAmount)}, get ${naira(r.rewardAmount)}</p>
      <p style="margin:6px 0 0;text-align:center;font-family:${BODY};font-size:14px;line-height:1.6;color:${C.muted}">Your friend gets ${naira(r.friendAmount)} off their first order${r.minOrder ? ` of ${naira(r.minOrder)} or more` : ""}. When it's delivered, we send you ${naira(r.rewardAmount)} off your next one.</p>
      ${codeChip(r.code)}${button(share, "Share on WhatsApp", false)}`)
  );
}

export function orderDeliveredEmail(site: Site, o: EmailOrder, opts: { deliveredAt: Date; reviewUrl: string | null; referral?: EmailReferral | null }): Rendered {
  const name = firstName(o.customerName);
  const verb = o.fulfillmentType === "DELIVERY" ? "delivered" : o.fulfillmentType === "PICKUP" ? "collected" : "served";
  const when = opts.deliveredAt.toLocaleTimeString("en-NG", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Africa/Lagos" });
  // Every star goes to the same place: asking only happy customers for public reviews breaks Google's rules.
  const reviewHref = opts.reviewUrl || o.whatsappUrl || site.whatsappUrl || site.url;
  const stars = [1, 2, 3, 4, 5]
    .map((n) => `<a href="${esc(reviewHref)}" aria-label="${n} star${n > 1 ? "s" : ""}" style="display:inline-block;padding:0 6px;font-size:34px;line-height:1;color:${C.amber};text-decoration:none">☆</a>`)
    .join("");
  const where = o.fulfillmentType === "DELIVERY" ? o.address || "Your address" : o.branchName;

  const html = layout(site, {
    preheader: `Thank you, ${name}! How was your meal?`,
    badge: pill(`#${o.orderNumber}`),
    body: `<tr><td align="center" style="padding:36px 28px 8px">
        <div style="width:72px;height:72px;line-height:72px;border-radius:36px;background:${C.cardHigh};border:1px solid ${C.border};font-size:32px;color:${C.amber};text-align:center">✓</div>
        <h1 style="margin:20px 0 6px;font-family:${HEAD};font-size:30px;font-weight:800;color:${C.text}">Thank you, ${esc(name)}!</h1>
        <p style="margin:0;font-family:${BODY};font-size:15px;color:${C.muted}">Order ${verb} today at ${esc(when)}. We hope you enjoy every bite.</p>
      </td></tr>
      ${section(
        twoUp(
          box(`${label(o.fulfillmentType === "DELIVERY" ? "Delivered to" : "Where")}<p style="margin:0;font-family:${BODY};font-size:14px;line-height:1.5;color:${C.text}">${esc(where)}</p>`, 18),
          box(`${label("Total paid")}<p style="margin:0;font-family:${HEAD};font-size:24px;font-weight:800;color:${C.amber}">${naira(o.total)}</p>`, 18)
        )
      )}
      ${section(
        box(`<p style="margin:0;text-align:center;font-family:${HEAD};font-size:22px;font-weight:700;color:${C.text}">How was your meal?</p>
          <p style="margin:6px 0 16px;text-align:center;font-family:${BODY};font-size:14px;color:${C.muted}">${
            opts.reviewUrl ? "Tap a star to leave us a quick Google review. It really helps a small kitchen like ours." : "Tap a star and tell us on WhatsApp. We read every message."
          }</p>
          <p style="margin:0;text-align:center">${stars}</p>`)
      )}
      ${opts.referral ? referralBox(opts.referral) : ""}
      ${section(`${button(site.url, "Order again")}${gap(8)}`)}`,
  });
  return {
    subject: `Thank you, ${name}! Order #${o.orderNumber} ${verb}`,
    html,
    text: `Thank you, ${name}!\n\nYour order #${o.orderNumber} was ${verb} at ${when}. Total paid: ${naira(o.total)}.\n\nHow was your meal? ${
      opts.reviewUrl ? `Leave us a quick review: ${opts.reviewUrl}` : "Tell us on WhatsApp."
    }${opts.referral ? `\n\nGive ${naira(opts.referral.friendAmount)}, get ${naira(opts.referral.rewardAmount)}: share your code ${opts.referral.code} with a friend. ${opts.referral.link}` : ""}\n\nOrder again: ${site.url}${footerText(site)}`,
  };
}

// ───────────────────────────── referral reward ─────────────────────────────

/** Sent when a friend's first order is delivered. Never names the friend: who orders what is their business. */
export function referralRewardEmail(site: Site, r: { code: string; amount: number; minOrder: number; endsAt: Date }): Rendered {
  const until = r.endsAt.toLocaleDateString("en-NG", { day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Lagos" });
  const terms = `${r.minOrder ? `On food worth ${naira(r.minOrder)} or more. ` : ""}Use it once, by ${until}.`;
  const link = `${site.url}/?code=${encodeURIComponent(r.code)}`;
  return {
    subject: `You've earned ${naira(r.amount)} off: your friend just ordered`,
    html: layout(site, {
      preheader: `Use ${r.code} for ${naira(r.amount)} off your next order.`,
      body: `${hero({ kicker: "Thank you", title: `${naira(r.amount)} off your next order`, lead: "A friend used your code and their food has been delivered. Here's your thank-you." })}
      ${section(box(`${codeChip(r.code)}<p style="margin:0;text-align:center;font-family:${BODY};font-size:14px;line-height:1.6;color:${C.muted}">${esc(terms)}</p>`))}
      ${section(`${button(link, "Order with my code")}${gap(8)}`)}`,
    }),
    text: `${naira(r.amount)} off your next order\n\nA friend used your code and their food has been delivered. Here's your thank-you.\n\nYour code: ${r.code}\n${terms}\n\nOrder: ${link}${footerText(site)}`,
  };
}

// ───────────────────────────── 5. cancelled ─────────────────────────────

/**
 * "started": Paystack accepted the refund. "pending": the automatic refund didn't go through yet and our team is
 * finishing it by hand. "none": nothing was charged.
 */
export type RefundState = "started" | "pending" | "none";

export function orderCancelledEmail(site: Site, o: EmailOrder, opts: { refund: RefundState }): Rendered {
  const name = firstName(o.customerName);
  const lead =
    opts.refund === "none"
      ? `Sorry, ${name}. Your order couldn't be completed and has been cancelled. You haven't been charged.`
      : opts.refund === "started"
        ? `Sorry, ${name}. Your order couldn't be completed and has been cancelled. We've started a full refund.`
        : `Sorry, ${name}. Your order couldn't be completed and has been cancelled. Our team is processing your full refund and will confirm by email.`;
  const status =
    opts.refund === "started"
      ? `<span style="display:inline-block;padding:7px 12px;border-radius:999px;background:${C.cardHigh};border:1px solid ${C.border};font-family:${BODY};font-size:12px;font-weight:700;white-space:nowrap;color:${C.amber}">● Refund started</span>`
      : `<span style="display:inline-block;padding:7px 12px;border-radius:999px;background:${C.cardHigh};border:1px solid ${C.border};font-family:${BODY};font-size:12px;font-weight:700;white-space:nowrap;color:${C.muted}">● Refund in progress</span>`;

  const refundBox =
    opts.refund === "none"
      ? ""
      : section(
          box(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
            <td valign="top"><p style="margin:0 0 4px;font-family:${BODY};font-size:13px;font-weight:700;color:${C.muted}">Refund amount</p>
              <p style="margin:0;font-family:${HEAD};font-size:32px;font-weight:800;color:${C.amber}">${naira(o.total)}</p></td>
            <td align="right" valign="top">${status}</td></tr></table>
            <div style="height:1px;background:${C.border};margin:18px 0"></div>
            ${twoUp(
              `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid ${C.border};border-radius:12px"><tr><td style="padding:14px">${label("Refunded to")}<p style="margin:0;font-family:${BODY};font-size:14px;line-height:1.5;color:${C.text}">The card or bank account you paid with</p></td></tr></table>`,
              `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid ${C.border};border-radius:12px"><tr><td style="padding:14px">${label("Timeline")}<p style="margin:0;font-family:${BODY};font-size:14px;line-height:1.5;color:${C.text}">Usually 3 to 7 working days, depending on your bank</p></td></tr></table>`
            )}`)
        );

  const line = (k: string, v: string, n: number) =>
    `<tr><td style="padding:12px 0;${n ? `border-top:1px solid ${C.border};` : ""}font-family:${BODY};font-size:15px;color:${C.text}">${k}</td><td align="right" style="padding:12px 0 12px 12px;${n ? `border-top:1px solid ${C.border};` : ""}font-family:${BODY};font-size:15px;color:${C.muted};white-space:nowrap">${v}</td></tr>`;
  const rows = [
    ...o.items.map((i) => [`${i.quantity} × ${esc(i.name)}`, naira(i.lineTotal)]),
    ...(o.discount ? [[esc(discountLabel(o)), `−${naira(o.discount)}`]] : []),
    ...(o.packFee > 0 ? [["Takeaway packs", naira(o.packFee)]] : []),
    ["VAT (7.5%)", naira(o.tax)],
    ...(o.fulfillmentType === "DELIVERY" ? [["Delivery", naira(o.deliveryFee)]] : []),
  ];
  const summary = box(`<p style="margin:0 0 6px;font-family:${BODY};font-size:13px;font-weight:700;letter-spacing:.6px;color:${C.muted}">Cancelled items</p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rows.map(([k, v], n) => line(k, v, n)).join("")}</table>`);

  const html = layout(site, {
    preheader: opts.refund === "none" ? "Your order was cancelled. You haven't been charged." : `Your order was cancelled and ${naira(o.total)} is being refunded.`,
    badge: pill(`#${o.orderNumber}`),
    body: `<tr><td align="center" style="padding:36px 28px 8px">
        <div style="width:72px;height:72px;line-height:72px;border-radius:36px;background:#4A0F0F;border:1px solid #8A2A24;font-family:${BODY};font-size:30px;font-weight:700;color:#FF8A7A;text-align:center">✕</div>
        <h1 style="margin:20px 0 8px;font-family:${HEAD};font-size:30px;font-weight:800;color:${C.text}">Order cancelled</h1>
        <p style="margin:0 auto;max-width:440px;font-family:${BODY};font-size:15px;line-height:1.6;color:${C.muted}">${esc(lead)}</p>
      </td></tr>
      ${refundBox}
      ${section(summary)}
      ${section(`${button(site.url, "Browse the menu →")}${gap(8)}`)}`,
  });
  const refundText =
    opts.refund === "started"
      ? `\n\nRefund: ${naira(o.total)} to the card or bank account you paid with, usually within 3 to 7 working days.`
      : opts.refund === "pending"
        ? `\n\nRefund: our team is processing your ${naira(o.total)} refund and will confirm by email.`
        : "";
  return {
    subject: opts.refund === "none" ? `Your De-Foodies order #${o.orderNumber} was cancelled` : `Order #${o.orderNumber} cancelled: your refund is on the way`,
    html,
    text: `Order cancelled\n\n${lead}${refundText}\n\nOrder #${o.orderNumber}\n${itemsText(o)}${footerText(site)}`,
  };
}

// ───────────────────────────── to the team: new order ─────────────────────────────

export interface NewOrderAlert {
  phone: string | null;
  email: string | null;
  /** "Chowdeck", "Our rider"… */
  courier: string | null;
  /** "TikTok", "Instagram · december-jollof" */
  source: string | null;
  adminUrl: string;
  /** Opens WhatsApp with the confirmation already written to the customer */
  whatsappUrl: string | null;
}

/** Sent to the team the moment a payment clears, so nobody has to watch Paystack's emails. */
export function newOrderAlertEmail(site: Site, o: EmailOrder, a: NewOrderAlert): Rendered {
  const how = o.fulfillmentType === "DELIVERY" ? `Delivery${a.courier ? ` · ${a.courier}` : ""}` : o.fulfillmentType === "PICKUP" ? "Pickup" : "Dine-in";
  const facts = [
    ["Customer", o.customerName || "Customer"],
    ["Phone", a.phone],
    ["Email", a.email],
    [o.fulfillmentType === "DELIVERY" ? "Deliver to" : "Where", o.fulfillmentType === "DELIVERY" ? o.address : o.branchName],
    ["Kitchen", o.branchName],
    ["Cook", o.scheduledText ? `${o.scheduledText} (the customer chose later)` : null],
    ["How", how],
    ["Came from", a.source],
    ["Code", o.promoCode ? `${o.promoCode} (−${naira(o.discount ?? 0)})` : null],
  ].filter((f): f is [string, string] => !!f[1]);
  const rows = facts
    .map(([k, v]) => `<tr><td valign="top" style="padding:5px 12px 5px 0;font-family:${BODY};font-size:13px;color:${C.muted};white-space:nowrap">${k}</td><td style="padding:5px 0;font-family:${BODY};font-size:14px;color:${C.text}">${esc(v)}</td></tr>`)
    .join("");
  return {
    subject: `New order ${naira(o.total)}: ${o.customerName || "Customer"} (${how})`,
    html: layout(site, {
      preheader: `${o.items.map((i) => `${i.quantity}× ${i.name}`).join(", ")}`,
      badge: pill(`#${o.orderNumber.slice(-6)}`, "amber"),
      body: `${hero({ kicker: "New paid order", title: naira(o.total), lead: o.scheduledText ? `${o.customerName || "A customer"} just paid for an order to cook ${o.scheduledText} at ${o.branchName}. It shows on the kitchen screen when it's due.` : `${o.customerName || "A customer"} just paid. Start cooking at ${o.branchName}: it's promised in ${PREP_RANGE}.` })}
      ${section(box(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rows}</table>`))}
      ${section(receipt(o, "Items"))}
      ${section(`${a.whatsappUrl ? button(a.whatsappUrl, `Message ${firstName(o.customerName)} on WhatsApp`) : ""}${button(a.adminUrl, "Open the order", !a.whatsappUrl)}${gap(8)}`)}`,
    }),
    text: `New paid order #${o.orderNumber}: ${naira(o.total)}\n\n${facts.map(([k, v]) => `${k}: ${v}`).join("\n")}\n\n${itemsText(o)}\n\nOpen: ${a.adminUrl}${a.whatsappUrl ? `\nWhatsApp the customer: ${a.whatsappUrl}` : ""}`,
  };
}
