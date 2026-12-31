import { PREP_RANGE } from "./prep-time";

/**
 * WhatsApp helpers. We use plain click-to-chat links (wa.me): no Meta approval or API needed, and the same
 * links work on a phone and on WhatsApp Web. Nothing here sends a message by itself; a person taps Send.
 */

/**
 * Turns whatever a customer typed into international digits (no plus), or null if it can't be a real number.
 * "0803 123 4567", "+234 803 123 4567" and "2348031234567" all become "2348031234567".
 * Numbers from other countries are accepted when they start with + or 00 (family abroad ordering for home).
 */
export function normalizePhone(input: string): string | null {
  const raw = (input ?? "").trim();
  if (!raw) return null;
  const digits = raw.replace(/\D/g, "");
  if (!digits) return null;

  const international = raw.startsWith("+") || raw.startsWith("00");
  const intl = raw.startsWith("00") ? digits.slice(2) : digits;

  // Nigerian mobile: 234 + 10 digits starting 7, 8 or 9
  if (/^234[789]\d{9}$/.test(intl) && (international || intl === digits)) return intl;
  if (/^0[789]\d{9}$/.test(digits)) return `234${digits.slice(1)}`;
  if (/^[789]\d{9}$/.test(digits)) return `234${digits}`;

  // Another country, written with + or 00 (E.164 allows up to 15 digits)
  if (international && /^[1-9]\d{7,14}$/.test(intl) && !intl.startsWith("234")) return intl;
  return null;
}

/** A tap-to-chat link. With no phone it opens WhatsApp's contact picker (used for "share"). */
export function waLink(phone: string | null | undefined, text: string): string {
  const base = phone ? `https://wa.me/${phone.replace(/\D/g, "")}` : "https://wa.me/";
  return `${base}?text=${encodeURIComponent(text)}`;
}

/** The business WhatsApp number, as digits. Empty when it hasn't been set. */
export function businessWhatsApp(): string {
  return (process.env.NEXT_PUBLIC_WHATSAPP_NUMBER ?? process.env.WHATSAPP_NUMBER ?? "").replace(/\D/g, "");
}

export function naira(n: number | string): string {
  return `₦${Number(n).toLocaleString("en-NG", { maximumFractionDigits: 2 })}`;
}

export interface OrderMessageInput {
  name: string;
  lines: { qty: number; title: string; extras?: string }[];
  total: number | string;
  address?: string | null;
  area?: string | null;
  foundingNumber?: number | null;
  orderNumber?: string | null;
}

function orderLines(lines: OrderMessageInput["lines"]): string {
  return lines.map((l) => `• ${l.qty}× ${l.title}${l.extras ? ` (${l.extras})` : ""}`).join("\n");
}

/** What the customer sends US after paying, so the order lands in our WhatsApp with everything in it. */
export function customerOrderMessage(o: OrderMessageInput): string {
  const details = [
    `Total paid: ${naira(o.total)}`,
    o.address ? `Deliver to: ${o.address}${o.area ? `, ${o.area}` : ""}` : o.area ? `Area: ${o.area}` : null,
    o.orderNumber ? `Ref: ${o.orderNumber}` : null,
    `Name: ${o.name}`,
  ].filter((l): l is string => !!l);
  return [
    `Hi De-Foodies! 👋 ${o.foundingNumber ? `Founding order #${o.foundingNumber}` : "My pre-order"} is paid.`,
    orderLines(o.lines),
    details.join("\n"),
  ].join("\n\n");
}

/** Admin → customer: confirm a paid pre-order. */
export function confirmPaidMessage(o: { name: string; foundingNumber?: number | null; opening?: string | null }): string {
  const first = o.name.trim().split(/\s+/)[0] || "there";
  return [
    `Hi ${first}! This is De-Foodies City Hub. 🎉`,
    `Your ${o.foundingNumber ? `founding order #${o.foundingNumber}` : "pre-order"} is confirmed and paid.`,
    o.opening ? `We deliver from opening day (${o.opening}) and will message you before we leave the kitchen.` : "We'll message you on opening day before we leave the kitchen.",
    "Is your delivery address still correct?",
  ].join("\n");
}

/** Admin → customer: they gave a number but never paid. */
export function chaseUnpaidMessage(o: { name: string; cartSummary?: string | null; total?: number | string | null }): string {
  const first = o.name.trim().split(/\s+/)[0] || "there";
  const what = o.cartSummary ? ` (${o.cartSummary}${o.total ? `, ${naira(o.total)}` : ""})` : "";
  return [
    `Hi ${first}! This is De-Foodies City Hub. 👋`,
    `You started a pre-order${what} but it isn't paid yet. Still want it? I can hold your spot, or help if the payment gave you trouble.`,
  ].join("\n");
}

/**
 * Admin → a customer who started checking out a live order but never paid. There is no safe "pay" link to send
 * (the tracking page only follows an order), so we ask for a YES and resend the payment link ourselves.
 */
export function stillWantItMessage(o: { name: string; items?: { quantity: number; name: string }[]; total?: number | string | null }): string {
  const first = o.name.trim().split(/\s+/)[0] || "there";
  const shown = (o.items ?? []).slice(0, 3).map((i) => `${i.quantity}× ${i.name}`);
  const more = (o.items?.length ?? 0) > 3 ? ` +${(o.items?.length ?? 0) - 3} more` : "";
  const what = shown.length ? ` (${shown.join(", ")}${more}${o.total ? `, ${naira(o.total)}` : ""})` : o.total ? ` (${naira(o.total)})` : "";
  return [
    `Hi ${first}! This is De-Foodies City Hub. 👋`,
    `You started an order${what} but it didn't go through. Still want it? We'll cook it fresh, ready in ${PREP_RANGE}.`,
    "Just reply YES and I'll send your payment link right away. 🍲",
  ].join("\n\n");
}

/**
 * Admin → a past customer who ticked the marketing box: a warm "order again". Never mentions a discount, because
 * there may not be one. `lastDish` is their most recent dish when we know it.
 */
export function winBackMessage(o: { name: string; lastDish?: string | null; siteUrl?: string | null }): string {
  const first = o.name.trim().split(/\s+/)[0] || "there";
  return [
    `Hi ${first}! This is De-Foodies City Hub. 👋`,
    o.lastDish ? `It's been a while! Missing your ${o.lastDish}? We'd love to cook it for you again.` : "It's been a while! We'd love to cook for you again.",
    `Everything is cooked fresh after you order, ready in ${PREP_RANGE}.${o.siteUrl ? `\n\nOrder here: ${o.siteUrl}` : ""}`,
    "Or just reply here and tell us what you fancy. 🍲",
  ].join("\n\n");
}

/** Admin → someone who asked about an event. */
export function eventFollowUpMessage(o: { name: string; note?: string | null }): string {
  const first = o.name.trim().split(/\s+/)[0] || "there";
  return [
    `Hi ${first}! This is De-Foodies City Hub. 👋`,
    o.note ? `Thanks for telling us about your event ("${o.note.slice(0, 120)}").` : "Thanks for telling us about your event.",
    "How many people are you feeding, and what date?",
  ].join("\n");
}

export interface MadeToOrderMessageInput {
  name: string;
  dish: string;
  where: "home" | "delivery";
  people?: string;
  area?: string;
  note?: string;
}

/** Customer → us: a made-to-order request (soup, stew, chicken…). */
export function madeToOrderMessage(o: MadeToOrderMessageInput): string {
  return [
    `Hi De-Foodies! 👋 I'd like ${o.dish}, made to order.`,
    [
      o.where === "home" ? "Please come and cook at my home." : "Please cook at yours and deliver to me.",
      o.people ? `For: ${/^\d+$/.test(o.people) ? `${o.people} people` : o.people}` : null,
      o.area ? `Area: ${o.area}` : null,
      o.note ? `How I like it: ${o.note}` : null,
      `Name: ${o.name}`,
    ]
      .filter(Boolean)
      .join("\n"),
    "Please send me the market list.",
  ].join("\n\n");
}

export interface CateringMessageInput {
  name: string;
  eventType: string;
  date?: string;
  guests?: string;
  area?: string;
  note?: string;
}

/** Customer → us: a catering request from /catering. */
export function cateringRequestMessage(o: CateringMessageInput): string {
  return [
    `Hi De-Foodies! 👋 I'd like catering for a ${o.eventType.toLowerCase()}.`,
    [
      o.date ? `Date: ${o.date}` : null,
      o.guests ? `Guests: ${o.guests}` : null,
      o.area ? `Area: ${o.area}` : null,
      o.note ? `Details: ${o.note}` : null,
      `Name: ${o.name}`,
    ]
      .filter(Boolean)
      .join("\n"),
    "Please send me a menu and quote.",
  ].join("\n\n");
}

/**
 * Admin → a customer whose order was just delivered: ask for a Google review (the playbook's #1 local-search lever).
 * Without a review link it still asks for feedback, so the button is useful before the Business Profile is live.
 */
export function reviewRequestMessage(o: { name: string; reviewUrl?: string | null }): string {
  const first = o.name.trim().split(/\s+/)[0] || "there";
  return [
    `Hi ${first}! This is De-Foodies City Hub. 👋`,
    "Thank you for ordering with us. We hope you enjoyed it!",
    o.reviewUrl
      ? `If you did, would you leave us a quick Google review? It takes a minute and really helps a small kitchen:\n${o.reviewUrl}`
      : "How was everything? A quick reply with what you liked (or what we can do better) would mean a lot.",
  ].join("\n\n");
}

/** Admin → someone who asked for a made-to-order dish. */
export function requestFollowUpMessage(o: { name: string; note?: string | null }): string {
  const first = o.name.trim().split(/\s+/)[0] || "there";
  return [
    `Hi ${first}! This is De-Foodies City Hub. 👋`,
    o.note ? `We got your request: ${o.note.slice(0, 160)}.` : "We got your request.",
    "We're putting together your market list. When would you like it cooked?",
  ].join("\n");
}

/** Customer → friends: the share message for a WhatsApp status or chat. */
export function shareMessage(url: string, foundingNumber?: number | null): string {
  return [
    foundingNumber
      ? `I'm Founding Customer #${foundingNumber} at De-Foodies City Hub 🍲`
      : "I just pre-ordered from De-Foodies City Hub 🍲",
    "Authentic Nigerian food, delivered. Order before they open:",
    url,
  ].join("\n");
}

export interface OrderUpdateInput {
  name: string;
  orderNumber: string;
  status: string;
  fulfillmentType: string;
  /** What they paid, in naira */
  total?: number | null;
  items?: { quantity: number; name: string }[];
  /** Full link to follow the order (a guest's carries its signature) */
  trackUrl?: string | null;
  branchName?: string | null;
  rider?: { name?: string | null; phone?: string | null } | null;
  /** "45–60 mins", "12–27 mins"… */
  readyText?: string | null;
  /** The customer chose to have it cooked later: "Saturday at 10am" */
  scheduledText?: string | null;
  /** Their own referral code, added to the last message (food on its way / ready to collect). Null when it's off. */
  referral?: { code: string; link: string; friendAmount: number; rewardAmount: number } | null;
}

/** "P.S." line inviting them to share their code. Empty when there's no offer. */
function referralLine(r: OrderUpdateInput["referral"]): string {
  if (!r) return "";
  return `\n\nP.S. Know someone who'd love this? Share your code *${r.code}*: they get ${naira(r.friendAmount)} off their first order, and you get ${naira(r.rewardAmount)} off your next one once theirs is delivered. Their link: ${r.link}`;
}

/**
 * Admin → customer: a personal WhatsApp message that matches where the order is. Sent by a person (tap, then Send),
 * so it reads like a person wrote it. Null when there's nothing useful to say (cancelled, unpaid).
 */
export function orderUpdateMessage(o: OrderUpdateInput): string | null {
  const first = o.name.trim().split(/\s+/)[0] || "there";
  const ref = `#${o.orderNumber.slice(-6)}`; // the full number is long; the end is enough to find it
  const follow = o.trackUrl ? `\n\nFollow it live here: ${o.trackUrl}` : "";
  const pickup = o.fulfillmentType === "PICKUP";
  switch (o.status) {
    case "CONFIRMED":
    case "PREPARING": {
      const items = o.items?.length ? `\n\n${o.items.map((i) => `• ${i.quantity}× ${i.name}`).join("\n")}` : "";
      const lead =
        o.status === "CONFIRMED"
          ? `We've received your order ${ref}${o.total ? ` and your payment of ${naira(o.total)}` : ""}. Thank you! 🙏`
          : `Your order ${ref} is on the fire now. 🔥`;
      const timing =
        o.status === "CONFIRMED" && o.scheduledText
          ? `As you asked, we'll start cooking it ${o.scheduledText}${o.branchName ? ` at our ${o.branchName} kitchen` : ""}, so it's ready about 45–60 mins later.`
          : `Everything is cooked fresh, so it'll be ready in about ${o.readyText || "45–60 mins"}.`;
      return `Hi ${first}! This is De-Foodies City Hub. 👋\n\n${lead}${items}\n\n${timing} ${
        pickup ? "We'll message you when it's ready to collect." : "We'll let you know when it's on the way."
      }${follow}\n\nAny questions, just reply here.`;
    }
    case "READY":
      return pickup
        ? `Hi ${first}! Your order ${ref} is packed and ready to collect${o.branchName ? ` at ${o.branchName}` : ""}. See you soon! 🛍️${referralLine(o.referral)}`
        : `Hi ${first}! Your order ${ref} is packed and ready. A rider is picking it up now. 🛵${follow}`;
    case "OUT_FOR_DELIVERY": {
      const rider = o.rider?.name ? `\n\nYour rider is ${o.rider.name}${o.rider.phone ? ` (${o.rider.phone})` : ""}.` : "";
      return `Hi ${first}! Your order ${ref} is on its way to you. 🛵${rider}${follow}\n\nPlease keep your phone close so the rider can reach you.${referralLine(o.referral)}`;
    }
    default:
      return null;
  }
}
