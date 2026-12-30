import { FulfillmentStatus, PaymentStatus, Prisma } from "@prisma/client";
import { dishPack } from "./pricing";
import { db } from "./db";
import { isOrderable } from "./branch-availability";
import { createOrderOrThrow } from "./create-order";
import { normalizePhone } from "./whatsapp";
import { OrderRuleError } from "./order-errors";
import { UserFacingError } from "./action-result";
import { announceOrder } from "./order-service";
import { getPreorderConfig } from "./preorder-config";
import { LeadInputSchema, PreorderInputSchema, EventLeadSchema, MadeToOrderRequestSchema, type LeadInput, type PreorderInput, type EventLeadInput, type MadeToOrderRequestInput } from "./schemas/preorder";

// ───────────────────────────── the menu shown on the coming-soon page ─────────────────────────────

export interface PreorderDish {
  id: string;
  /** For the dish's own page, /menu/<slug> */
  slug: string;
  title: string;
  description: string;
  price: number;
  /** Takeaway pack per portion; null = loose (shares the order's one pack). See constants/pricing.ts dishPack. */
  pack: number | null;
  imageUrl: string | null;
  category: string;
  groups: {
    id: string;
    name: string;
    isRequired: boolean;
    min: number;
    max: number;
    options: { name: string; priceDelta: number }[];
  }[];
}

/** The dishes a customer can pre-order, priced the way the order itself will be priced. */
export async function getPreorderMenu(): Promise<PreorderDish[]> {
  try {
    const branch =
      (await db.branch.findFirst({ where: { isActive: true }, orderBy: { createdAt: "asc" } })) ??
      (await db.branch.findFirst({ orderBy: { createdAt: "asc" } }));
    const rows = await db.menuItem.findMany({
      where: { isAvailable: true },
      include: {
        category: true,
        modifierGroups: { include: { options: true } },
        branchAvailability: branch ? { where: { branchId: branch.id } } : undefined,
      },
      orderBy: [{ category: { displayOrder: "asc" } }, { title: "asc" }],
    });
    return rows
      .filter((r) => isOrderable(r.isAvailable, r.branchAvailability?.[0]))
      .map((r) => ({
        id: r.id,
        slug: r.slug,
        title: r.title,
        description: r.description ?? "",
        price: Number((r.branchAvailability?.[0]?.branchPriceOverride ?? r.basePrice).toString()),
        imageUrl: r.imageUrl,
        pack: dishPack({ slug: r.slug, categorySlug: r.category.slug, isCombo: r.isBentoCombo, packFee: r.packFee }),
        category: r.category.title,
        groups: r.modifierGroups
          .map((g) => ({
            id: g.id,
            name: g.name,
            isRequired: g.isRequired,
            min: g.isRequired ? Math.max(1, g.minSelect) : g.minSelect,
            max: g.maxSelect,
            options: g.options.filter((o) => o.isAvailable).map((o) => ({ name: o.name, priceDelta: Number(o.priceDelta.toString()) })),
          }))
          .filter((g) => g.options.length > 0),
      }));
  } catch (err) {
    console.error("[preorder] couldn't load the menu:", err);
    return [];
  }
}

// ───────────────────────────── founding numbers ─────────────────────────────

/** How many pre-orders are paid, and (when a limit is configured) how many founding spots are left. */
export async function getFoundingStats(spots: number = getPreorderConfig().foundingSpots) {
  try {
    const taken = await db.instantOrder.count({ where: { isPreorder: true, paymentStatus: PaymentStatus.PAID } });
    return { taken, left: spots > 0 ? Math.max(0, spots - taken) : null };
  } catch {
    return { taken: 0, left: spots > 0 ? spots : null };
  }
}

/**
 * Gives a paid pre-order its number (#1, #2, …). Safe to call twice: an order that already has one keeps it.
 * Two payments landing at once can pick the same number; the unique column rejects one and it simply tries again.
 */
export async function assignFoundingNumber(orderNumber: string): Promise<number | null> {
  for (let attempt = 0; attempt < 6; attempt++) {
    const order = await db.instantOrder.findUnique({ where: { orderNumber }, select: { isPreorder: true, preorderNumber: true } });
    if (!order || !order.isPreorder) return null;
    if (order.preorderNumber) return order.preorderNumber;
    const top = await db.instantOrder.aggregate({ _max: { preorderNumber: true } });
    const next = (top._max.preorderNumber ?? 0) + 1;
    try {
      const res = await db.instantOrder.updateMany({ where: { orderNumber, preorderNumber: null }, data: { preorderNumber: next } });
      if (res.count === 1) return next;
    } catch (err) {
      if (!(err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002")) throw err;
    }
  }
  return null;
}

// ───────────────────────────── leads ─────────────────────────────

async function summarise(items: LeadInput["items"]) {
  if (items.length === 0) return { summary: null as string | null, total: null as number | null };
  const dishes = await db.menuItem.findMany({ where: { id: { in: items.map((i) => i.menuItemId) } }, select: { id: true, title: true, basePrice: true } });
  let total = 0;
  const parts: string[] = [];
  for (const i of items) {
    const d = dishes.find((x) => x.id === i.menuItemId);
    if (!d) continue;
    parts.push(`${i.quantity}x ${d.title}`);
    total += Number(d.basePrice.toString()) * i.quantity; // rough: ignores extras; this is only a note for follow-up
  }
  return { summary: parts.join(", ").slice(0, 400) || null, total: parts.length ? total : null };
}

function badPhone(): never {
  throw new UserFacingError("That WhatsApp number doesn't look right. Try something like 0803 123 4567.");
}

function firstIssue(err: unknown): never {
  if (err instanceof Error && err.name === "ZodError") {
    const issues = (err as unknown as { issues?: { message: string }[] }).issues;
    throw new UserFacingError(issues?.[0]?.message || "Please check your details and try again.");
  }
  throw err;
}

/** Saves (or refreshes) a pre-order lead. Called as soon as we have a name and a WhatsApp number. */
export async function saveLead(input: LeadInput) {
  let data: LeadInput;
  try {
    data = LeadInputSchema.parse(input);
  } catch (err) {
    firstIssue(err);
  }
  const whatsapp = normalizePhone(data.whatsapp) ?? badPhone();
  const { summary, total } = await summarise(data.items);
  const lead = await db.lead.upsert({
    where: { source_whatsapp: { source: "preorder", whatsapp } },
    create: { source: "preorder", name: data.name, whatsapp, cartSummary: summary, cartTotal: total },
    update: { name: data.name, ...(summary ? { cartSummary: summary, cartTotal: total } : {}) },
  });
  return { leadId: lead.id, whatsapp };
}

export async function saveEventLead(input: EventLeadInput) {
  let data: EventLeadInput;
  try {
    data = EventLeadSchema.parse(input);
  } catch (err) {
    firstIssue(err);
  }
  const whatsapp = normalizePhone(data.whatsapp) ?? badPhone();
  await db.lead.upsert({
    where: { source_whatsapp: { source: "event", whatsapp } },
    create: { source: "event", name: data.name, whatsapp, note: data.note ?? null },
    update: { name: data.name, note: data.note ?? null, contactedAt: null },
  });
}

/**
 * One made-to-order request (soup, stew, chicken…) per number: a newer one replaces it and shows as not yet answered.
 * Stored with source "soup" because that is what the first version of this form was called: existing rows keep working.
 */
export async function saveMadeToOrderRequest(input: MadeToOrderRequestInput) {
  let data: MadeToOrderRequestInput;
  try {
    data = MadeToOrderRequestSchema.parse(input);
  } catch (err) {
    firstIssue(err);
  }
  const whatsapp = normalizePhone(data.whatsapp) ?? badPhone();
  const note = [
    data.dish,
    data.where === "home" ? "cook at their home" : "cook at ours and deliver",
    data.people ? `for ${/^\d+$/.test(data.people) ? `${data.people} people` : data.people}` : null,
    data.note || null,
  ]
    .filter(Boolean)
    .join(" · ");
  const fields = { name: data.name, note, area: data.area || null };
  await db.lead.upsert({
    where: { source_whatsapp: { source: "soup", whatsapp } },
    create: { source: "soup", whatsapp, ...fields },
    update: { ...fields, contactedAt: null },
  });
}

// ───────────────────────────── the pre-order itself ─────────────────────────────

/** Paystack needs an email. If the customer didn't give one, make a stable placeholder from their number. */
export function receiptEmail(whatsapp: string, email?: string | null): string {
  if (email && email.includes("@")) return email;
  return `${whatsapp}@preorder.defoodiescityhub.com`;
}

/**
 * Turns the ticket into a real, unpaid order. Prices come from the menu, the total from the server.
 * Any earlier unpaid pre-order from the same number is cancelled first, so retrying never piles up duplicates.
 */
export async function createPreorder(input: PreorderInput) {
  let data: PreorderInput;
  try {
    data = PreorderInputSchema.parse(input);
  } catch (err) {
    firstIssue(err);
  }
  const whatsapp = normalizePhone(data.whatsapp) ?? badPhone();

  const { areas } = getPreorderConfig();
  const area = data.area?.trim() || undefined;
  if (areas.length > 0 && (!area || !areas.includes(area))) {
    throw new UserFacingError("Please choose one of the areas we deliver to.");
  }

  let created;
  try {
    created = await createOrderOrThrow(
      {
        branchId: "preorder",
        fulfillmentType: "DELIVERY",
        deliveryAddress: data.address,
        deliveryLocation: data.deliveryLocation,
        deliveryCourier: data.deliveryCourier,
        guestName: data.name,
        guestPhone: whatsapp,
        guestEmail: receiptEmail(whatsapp, data.email),
        items: data.items,
        promoCode: data.promoCode,
        visit: data.visit,
      },
      { preorder: { area } }
    );
  } catch (err) {
    if (err instanceof OrderRuleError) throw new UserFacingError(err.message);
    throw err;
  }

  await db.instantOrder.updateMany({
    where: {
      isPreorder: true,
      guestPhone: whatsapp,
      orderNumber: { not: created.orderNumber },
      paymentStatus: PaymentStatus.PENDING,
      status: FulfillmentStatus.AWAITING_PAYMENT,
    },
    data: { status: FulfillmentStatus.CANCELLED },
  });

  const { summary, total } = await summarise(data.items);
  await db.lead.upsert({
    where: { source_whatsapp: { source: "preorder", whatsapp } },
    create: { source: "preorder", name: data.name, whatsapp, area: area ?? null, address: data.address, cartSummary: summary, cartTotal: total, orderNumber: created.orderNumber },
    update: { name: data.name, area: area ?? null, address: data.address, cartSummary: summary, cartTotal: total, orderNumber: created.orderNumber },
  });

  return {
    orderId: created.orderId,
    orderNumber: created.orderNumber,
    totalKobo: created.payable.totalKobo,
    deliveryFee: Number(created.payable.deliveryFee),
    packFee: Number(created.payable.packFee),
    discount: Number(created.payable.discount),
    tax: Number(created.payable.tax),
    total: Number(created.payable.total),
    deliveryCourier: created.deliveryCourier,
    email: receiptEmail(whatsapp, data.email),
    whatsapp,
  };
}

/** "Rice & Chicken Combo (Jollof Rice, Chicken Thigh)" */
function titleWithChoices(i: { itemNameSnapshot: string; modifiersSnapshotJson?: string | null }) {
  const mods = JSON.parse(i.modifiersSnapshotJson || "[]") as { name: string }[];
  return mods.length ? `${i.itemNameSnapshot} (${mods.map((m) => m.name).join(", ")})` : i.itemNameSnapshot;
}

/** What the confirmation screen needs after a payment: just the number and the lines, nothing private. */
export async function getPreorderReceipt(orderNumber: string) {
  const o = await db.instantOrder.findUnique({
    where: { orderNumber },
    include: { items: true },
  });
  if (!o || !o.isPreorder || o.paymentStatus !== PaymentStatus.PAID) return null;
  return {
    foundingNumber: o.preorderNumber,
    total: o.totalAmount.toString(),
    orderNumber: o.orderNumber,
    lines: o.items.map((i) => {
      const mods = JSON.parse(i.modifiersSnapshotJson || "[]") as { name: string }[];
      return { qty: i.quantity, title: i.itemNameSnapshot, extras: mods.map((m) => m.name).join(", ") || undefined };
    }),
  };
}

/** After a pre-order is paid: give it its number and tell the owner. Never throws: payment must not fail because of this. */
export async function afterPreorderPaid(orderNumber: string) {
  try {
    const foundingNumber = await assignFoundingNumber(orderNumber);
    const to = (process.env.PREORDER_ALERT_EMAIL ?? "").trim();
    if (!to) return;
    const o = await db.instantOrder.findUnique({ where: { orderNumber }, include: { items: true } });
    if (!o) return;
    const { sendPreorderAlertEmail } = await import("./mail");
    await sendPreorderAlertEmail(to, {
      orderNumber,
      foundingNumber,
      name: o.guestName ?? "Customer",
      phone: o.guestPhone ?? "",
      total: `₦${Number(o.totalAmount.toString()).toLocaleString("en-NG")}`,
      summary: o.items.map((i) => `${i.quantity}x ${titleWithChoices(i)}`).join(", "),
    });
  } catch (err) {
    console.error("[preorder] post-payment step failed:", err);
  }
}

// ───────────────────────────── admin ─────────────────────────────

export async function getPreorderDashboard() {
  const [paid, unpaid, events, soups] = await Promise.all([
    db.instantOrder.findMany({
      where: { isPreorder: true, paymentStatus: PaymentStatus.PAID },
      include: { items: true },
      orderBy: { createdAt: "desc" },
      take: 300,
    }),
    db.lead.findMany({ where: { source: "preorder" }, orderBy: { createdAt: "desc" }, take: 300 }),
    db.lead.findMany({ where: { source: "event" }, orderBy: { createdAt: "desc" }, take: 100 }),
    db.lead.findMany({ where: { source: "soup" }, orderBy: { updatedAt: "desc" }, take: 100 }),
  ]);

  // A lead is "unpaid" unless its order is paid.
  const orderNumbers = unpaid.map((l) => l.orderNumber).filter((n): n is string => !!n);
  const paidNumbers = new Set(
    orderNumbers.length
      ? (await db.instantOrder.findMany({ where: { orderNumber: { in: orderNumbers }, paymentStatus: PaymentStatus.PAID }, select: { orderNumber: true } })).map((o) => o.orderNumber)
      : []
  );
  // …or unless the same number has paid some other pre-order.
  const paidPhones = new Set(paid.map((o) => o.guestPhone).filter((p): p is string => !!p));

  return {
    paid: paid.map((o) => ({
      id: o.id,
      orderNumber: o.orderNumber,
      foundingNumber: o.preorderNumber,
      name: o.guestName ?? "Customer",
      phone: o.guestPhone ?? "",
      address: o.deliveryAddress ?? "",
      area: o.deliveryArea ?? "",
      total: o.totalAmount.toString(),
      held: o.preorderHold,
      status: o.status,
      paidAt: o.updatedAt.toISOString(),
      lines: o.items.map((i) => ({ qty: i.quantity, title: titleWithChoices(i) })),
    })),
    unpaid: unpaid
      .filter((l) => !(l.orderNumber && paidNumbers.has(l.orderNumber)) && !paidPhones.has(l.whatsapp))
      .map((l) => ({
        id: l.id,
        name: l.name,
        whatsapp: l.whatsapp,
        area: l.area ?? "",
        cartSummary: l.cartSummary ?? "",
        cartTotal: l.cartTotal ? l.cartTotal.toString() : null,
        hasOrder: !!l.orderNumber,
        contactedAt: l.contactedAt ? l.contactedAt.toISOString() : null,
        createdAt: l.createdAt.toISOString(),
      })),
    soups: soups.map((l) => ({
      id: l.id,
      name: l.name,
      whatsapp: l.whatsapp,
      note: l.note ?? "",
      area: l.area ?? "",
      contactedAt: l.contactedAt ? l.contactedAt.toISOString() : null,
      createdAt: l.updatedAt.toISOString(),
    })),
    events: events.map((l) => ({
      id: l.id,
      name: l.name,
      whatsapp: l.whatsapp,
      note: l.note ?? "",
      contactedAt: l.contactedAt ? l.contactedAt.toISOString() : null,
      createdAt: l.createdAt.toISOString(),
    })),
  };
}

export async function markLeadContacted(leadId: string) {
  const res = await db.lead.updateMany({ where: { id: leadId }, data: { contactedAt: new Date() } });
  if (res.count === 0) throw new UserFacingError("That lead no longer exists.");
}

/**
 * Opening day: lets held pre-orders into the kitchen. Pass order ids to release some, or nothing for all of them.
 * Only paid, still-held, confirmed orders move; each one is announced so it shows up on the live kitchen feed.
 */
export async function releasePreorders(orderIds?: string[]) {
  const where = {
    isPreorder: true,
    preorderHold: true,
    paymentStatus: PaymentStatus.PAID,
    status: FulfillmentStatus.CONFIRMED,
    ...(orderIds ? { id: { in: orderIds } } : {}),
  };
  const rows = await db.instantOrder.findMany({ where, select: { id: true, orderNumber: true } });
  if (rows.length === 0) return { released: 0 };
  await db.instantOrder.updateMany({ where: { id: { in: rows.map((r) => r.id) } }, data: { preorderHold: false } });
  for (const r of rows) {
    try {
      await announceOrder(r.orderNumber, "order.paid"); // shows it on the live kitchen feed
    } catch {
      // the kitchen feed also polls, so a missed broadcast only delays it a few seconds
    }
  }
  return { released: rows.length };
}
