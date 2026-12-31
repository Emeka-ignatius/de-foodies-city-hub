import { FulfillmentStatus, PaymentStatus } from "@prisma/client";
import { db } from "./db";
import { appUrl, sendEmail } from "./mail";
import { computePayable } from "./pricing";
import { businessWhatsApp, orderUpdateMessage, waLink } from "./whatsapp";
import { sourceLabel } from "./attribution";
import { courierLabelFor } from "./delivery-labels";
import { knownPickupPoint, rideMinutes } from "./delivery-pricing";
import { trackingPath } from "./guest-access";
import { cookFrom, prepWindowText } from "./prep-time";
import { whenText } from "./branch-hours";
import { referralOfferFor } from "./referral-service";
import { getFirstOrderOffer } from "./first-order-offer";
import {
  orderCancelledEmail,
  orderConfirmedEmail,
  orderDeliveredEmail,
  orderStatusEmail,
  newOrderAlertEmail,
  referralRewardEmail,
  welcomeEmail,
  type EmailOrder,
  type FulfillmentKind,
  type RefundState,
  type Site,
  type UpdateStatus,
} from "./email/templates";

/**
 * Sends the customer emails at the right moments: welcome on sign-up, confirmation when payment lands (the first
 * paid order gets the "first order" version), an update as the order moves, and a thank-you when it's done.
 *
 * Every function here swallows its own errors and logs them: an email must never break a payment or a status change.
 */

export function emailSite(): Site {
  const url = appUrl();
  const wa = businessWhatsApp();
  return { url, logoUrl: `${url}/assets/de-foodies-logo-trimmed.png`, whatsappUrl: wa ? `https://wa.me/${wa}` : null };
}

/**
 * Addresses we made up ourselves can't receive mail: pre-orders without an email get "<phone>@preorder…", and older
 * checkouts used a shared placeholder. Sending to them would only bounce and hurt our sender reputation.
 */
export function isRealCustomerEmail(email: string | null | undefined): email is string {
  if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return false;
  const e = email.toLowerCase();
  return !e.endsWith("@preorder.defoodiescityhub.com") && e !== "customer@defoodiescityhub.com";
}

function parseMods(json: string): { name?: string }[] {
  try {
    const v = JSON.parse(json);
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

const absolute = (url: string | null | undefined, base: string) => (!url ? null : /^https?:\/\//.test(url) ? url : `${base}${url.startsWith("/") ? "" : "/"}${url}`);

async function loadOrder(orderId: string) {
  return db.instantOrder.findUnique({
    where: { id: orderId },
    include: {
      items: { include: { menuItem: { select: { imageUrl: true, prepTimeMinutes: true } } } },
      branch: { select: { name: true, address: true, latitude: true, longitude: true } },
      user: { select: { name: true, email: true } },
      assignedAgent: { select: { name: true, phone: true } },
    },
  });
}
type LoadedOrder = NonNullable<Awaited<ReturnType<typeof loadOrder>>>;

function toEmailOrder(o: LoadedOrder, site: Site): EmailOrder {
  const pay = computePayable(o.totalAmount.toString(), o.fulfillmentType, o.deliveryFee, o.packFee, o.discount);
  return {
    orderNumber: o.orderNumber,
    customerName: o.guestName ?? o.user?.name ?? "",
    fulfillmentType: o.fulfillmentType as FulfillmentKind,
    items: o.items.map((i) => ({
      name: i.itemNameSnapshot,
      quantity: i.quantity,
      lineTotal: Number(i.unitPriceSnapshot) * i.quantity,
      details: parseMods(i.modifiersSnapshotJson)
        .map((m) => String(m.name ?? "").trim())
        .filter(Boolean),
    })),
    subtotal: Number(pay.subtotal),
    discount: Number(pay.discount),
    promoCode: o.promoCode,
    tax: Number(pay.tax),
    packFee: Number(pay.packFee),
    deliveryFee: Number(pay.deliveryFee),
    total: Number(pay.total),
    address: [o.deliveryAddress, o.deliveryArea].filter(Boolean).join(", ") || null,
    branchName: o.branch.name,
    branchAddress: o.branch.address || null,
    scheduledText: o.scheduledFor && o.scheduledFor.getTime() > Date.now() ? whenText(o.scheduledFor) : null,
    // Account holders sign in to track; a guest's link carries a signature that opens just this one order.
    // (Pre-orders wait on opening day, so they have nothing to track yet.)
    trackUrl: o.isPreorder && o.preorderHold ? null : `${site.url}${trackingPath(o.orderNumber, { guest: !o.userId })}`,
    whatsappUrl: site.whatsappUrl,
    imageUrl: absolute(o.items.find((i) => i.menuItem?.imageUrl)?.menuItem?.imageUrl, site.url),
    isPreorder: o.isPreorder && o.preorderHold,
  };
}

const recipient = (o: LoadedOrder) => [o.guestEmail, o.user?.email].find(isRealCustomerEmail) ?? null;

/** True when this customer has no other paid order before this one. */
async function isFirstPaidOrder(o: LoadedOrder): Promise<boolean> {
  const who = o.userId ? { userId: o.userId } : o.guestEmail ? { guestEmail: o.guestEmail } : null;
  if (!who) return false;
  const earlier = await db.instantOrder.count({
    where: { ...who, id: { not: o.id }, paymentStatus: { in: [PaymentStatus.PAID, PaymentStatus.REFUNDED] }, createdAt: { lte: o.createdAt } },
  });
  return earlier === 0;
}

/** Sent once, when payment is confirmed. */
export async function emailOrderConfirmed(orderId: string): Promise<boolean> {
  try {
    const o = await loadOrder(orderId);
    const to = o && recipient(o);
    if (!o || !to) return false;
    const site = emailSite();
    const first = await isFirstPaidOrder(o);
    const m = orderConfirmedEmail(site, toEmailOrder(o, site), { firstOrder: first });
    return sendEmail(to, m.subject, m.html, m.text, { idempotencyKey: `order-${o.orderNumber}-confirmed`, tag: first ? "first_order" : "order_confirmed" });
  } catch (err) {
    console.error("[mail] Order confirmation email failed:", err);
    return false;
  }
}

/** Which email (if any) a new status gets. Dine-in guests are at the table, so they only get the receipt. */
export function emailForStatus(status: FulfillmentStatus | string, kind: FulfillmentKind): UpdateStatus | "DELIVERED" | null {
  if (kind === "DINE_IN") return null;
  if (status === "PREPARING" || status === "READY" || status === "DELIVERED") return status;
  if (status === "OUT_FOR_DELIVERY" && kind === "DELIVERY") return status;
  return null; // CONFIRMED has its own email; CANCELLED has the refund email
}

/** Sent each time the order moves forward: preparing, ready/packed, on the way, and the thank-you when done. */
export async function emailOrderStatus(orderId: string, status: FulfillmentStatus): Promise<boolean> {
  try {
    const o = await loadOrder(orderId);
    const to = o && recipient(o);
    if (!o || !to || o.paymentStatus !== PaymentStatus.PAID) return false;
    const which = emailForStatus(status, o.fulfillmentType as FulfillmentKind);
    if (!which) return false;
    const site = emailSite();
    const eo = toEmailOrder(o, site);
    const key = { idempotencyKey: `order-${o.orderNumber}-${which.toLowerCase()}` };

    if (which === "DELIVERED") {
      const referral = await referralOfferFor(to, eo.customerName); // null while the offer is switched off
      const m = orderDeliveredEmail(site, eo, { deliveredAt: new Date(), reviewUrl: process.env.NEXT_PUBLIC_GOOGLE_REVIEW_URL || null, referral });
      return sendEmail(to, m.subject, m.html, m.text, { ...key, tag: "order_thank_you" });
    }

    let etaMinutes: number | null = null;
    if (which === "PREPARING") etaMinutes = Math.max(15, ...o.items.map((i) => i.menuItem?.prepTimeMinutes ?? 0));
    if (which === "OUT_FOR_DELIVERY" && o.deliveryLat != null && o.deliveryLng != null) {
      const kitchen = knownPickupPoint(o.branch);
      if (kitchen) etaMinutes = rideMinutes(kitchen, { lat: o.deliveryLat, lng: o.deliveryLng });
    }
    const rider =
      which === "OUT_FOR_DELIVERY"
        ? o.courierReference
          ? { name: o.courierRiderName, phone: o.courierRiderPhone, company: "Chowdeck rider" }
          : o.assignedAgent
            ? { name: o.assignedAgent.name, phone: o.assignedAgent.phone, company: "De-Foodies rider" }
            : null
        : null;
    const readyText = which === "PREPARING" ? prepWindowText((Date.now() - cookFrom(o.createdAt, o.scheduledFor).getTime()) / 60000) : null;
    const m = orderStatusEmail(site, eo, which, { etaMinutes, readyText, rider });
    return sendEmail(to, m.subject, m.html, m.text, { ...key, tag: `order_${which.toLowerCase()}` });
  } catch (err) {
    console.error(`[mail] Order status email (${status}) failed:`, err);
    return false;
  }
}

/**
 * Sent when a paid order is cancelled, and again if a refund that was stuck goes through later. Unpaid orders get
 * nothing: the customer never paid, so a "cancelled" email would only confuse them.
 */
export async function emailOrderCancelled(orderId: string, refund: Exclude<RefundState, "none">): Promise<boolean> {
  try {
    const o = await loadOrder(orderId);
    const to = o && recipient(o);
    if (!o || !to) return false;
    const site = emailSite();
    const m = orderCancelledEmail(site, toEmailOrder(o, site), { refund });
    return sendEmail(to, m.subject, m.html, m.text, { idempotencyKey: `order-${o.orderNumber}-cancelled-${refund}`, tag: "order_cancelled" });
  } catch (err) {
    console.error("[mail] Order cancelled email failed:", err);
    return false;
  }
}

/** Sent to a customer whose friend's first order has been delivered: their thank-you code. */
export async function emailReferralReward(to: string, r: { code: string; amount: number; minOrder: number; endsAt: Date; orderId: string }): Promise<boolean> {
  try {
    if (!isRealCustomerEmail(to)) return false;
    const m = referralRewardEmail(emailSite(), r);
    return sendEmail(to, m.subject, m.html, m.text, { idempotencyKey: `referral-reward-${r.orderId}`, tag: "referral_reward" });
  } catch (err) {
    console.error("[mail] Referral reward email failed:", err);
    return false;
  }
}

/** Where new-order alerts go: ORDER_ALERT_EMAIL, one address or several separated by commas. */
export function orderAlertRecipients(): string[] {
  return (process.env.ORDER_ALERT_EMAIL ?? "")
    .split(",")
    .map((e) => e.trim())
    .filter((e) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e));
}

/**
 * Tells the team a payment has cleared, with everything needed to start: the dishes, where it's going, and a button
 * that opens WhatsApp with the customer's confirmation already written. Pre-orders have their own alert.
 */
export async function emailOrderAlert(orderId: string): Promise<boolean> {
  try {
    const to = orderAlertRecipients();
    if (to.length === 0) return false;
    const o = await loadOrder(orderId);
    if (!o || o.isPreorder || o.paymentStatus !== PaymentStatus.PAID) return false;
    const site = emailSite();
    const eo = toEmailOrder(o, site);
    const phone = o.guestPhone ?? null;
    const message = orderUpdateMessage({
      name: eo.customerName,
      orderNumber: o.orderNumber,
      status: "CONFIRMED",
      fulfillmentType: o.fulfillmentType,
      total: eo.total,
      items: eo.items,
      trackUrl: eo.trackUrl,
      branchName: eo.branchName,
      scheduledText: eo.scheduledText,
    });
    const m = newOrderAlertEmail(site, eo, {
      phone,
      email: o.guestEmail ?? o.user?.email ?? null,
      courier: o.fulfillmentType === "DELIVERY" ? courierLabelFor(o.deliveryCourier) : null,
      source: o.trafficSource ? [sourceLabel(o.trafficSource), o.trafficCampaign].filter(Boolean).join(" · ") : null,
      adminUrl: `${site.url}/admin/orders?q=${encodeURIComponent(o.orderNumber)}`,
      whatsappUrl: phone && message ? waLink(phone, message) : null,
    });
    // One email to the whole team: each address sees the others, which is fine for staff.
    return sendEmail(to, m.subject, m.html, m.text, { idempotencyKey: `order-${o.orderNumber}-alert`, tag: "order_alert" });
  } catch (err) {
    console.error("[mail] New order alert failed:", err);
    return false;
  }
}

/** Sent right after someone creates an account. */
export async function emailWelcome(user: { id: string; email: string; name: string | null }): Promise<boolean> {
  try {
    if (!isRealCustomerEmail(user.email)) return false;
    const m = welcomeEmail(emailSite(), { name: user.name }, await getFirstOrderOffer());
    return sendEmail(user.email, m.subject, m.html, m.text, { idempotencyKey: `welcome-${user.id}`, tag: "welcome" });
  } catch (err) {
    console.error("[mail] Welcome email failed:", err);
    return false;
  }
}
