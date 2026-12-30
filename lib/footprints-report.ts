import { FulfillmentStatus, PaymentStatus } from "@prisma/client";
import { db } from "./db";
import { startOfBusinessDay } from "./branch-availability";
import { sourceLabel } from "./attribution";

/**
 * Admin → Marketing → Visitors: who visited, on what, from where, what they looked at, and where they stopped.
 * Built from footprints (SiteVisit / SiteVisitEvent) and the orders tied to those visits.
 */

export const VISITOR_DAYS = [1, 7, 30, 90];
const MAX_VISITS = 20_000;
const LAGOS_MS = 60 * 60 * 1000;

export interface CountRow {
  name: string;
  visits: number;
  orders?: number;
}

export interface FootprintStep {
  type: string;
  path: string | null;
  menuItemId: string | null;
  label: string | null;
  value: number | null;
  at: string;
}

const PAID = { paymentStatus: PaymentStatus.PAID, status: { not: FulfillmentStatus.CANCELLED } };

/** Why a checkout couldn't start, in plain words. */
export function issueText(label: string | null): string {
  if (!label) return "Unknown";
  if (label.startsWith("missing:")) return `Left out: ${label.slice(8).trim()}`;
  const known: Record<string, string> = {
    ITEM_SOLD_OUT: "A dish sold out",
    ITEM_UNAVAILABLE: "A dish wasn't available",
    ITEM_NOT_FOUND: "A dish was removed from the menu",
    BRANCH_CLOSED: "Ordering was paused",
    KITCHEN_CLOSED: "The kitchen had just closed",
    TABLE_REQUIRED: "No table chosen",
    TABLE_UNAVAILABLE: "Table taken",
    FULFILLMENT_UNAVAILABLE: "Delivery or pickup wasn't available",
    ADDRESS_NOT_LOCATED: "Address not found on the map",
    PROMO_INVALID: "Code refused",
    INVALID_ORDER: "Order details invalid",
    RATE_LIMITED: "Too many tries",
  };
  return known[label] ?? label;
}

/** A page path in words: "/" → "Home", "/menu/jollof-cember" → the dish's name. */
export function pageName(path: string | null, dishBySlug: Map<string, string>): string {
  if (!path || path === "/") return "Home";
  const dish = path.match(/^\/menu\/([^/]+)$/);
  if (dish) return dishBySlug.get(dish[1]) ?? `Dish: ${dish[1]}`;
  const named: Record<string, string> = {
    "/checkout": "Checkout",
    "/orders": "Order tracking",
    "/soups": "Made to order",
    "/catering": "Catering",
    "/subscriptions": "Meal-prep",
    "/refer": "Refer a friend",
    "/faq": "FAQ",
    "/login": "Sign in",
    "/sign-up": "Sign up",
    "/forgot-password": "Forgot password",
    "/coming-soon": "Coming soon",
  };
  return named[path] ?? path;
}

function tally<T>(items: T[], key: (t: T) => string | null | undefined) {
  const m = new Map<string, number>();
  for (const i of items) {
    const k = key(i) || "Unknown";
    m.set(k, (m.get(k) ?? 0) + 1);
  }
  return [...m.entries()].map(([name, visits]) => ({ name, visits })).sort((a, b) => b.visits - a.visits);
}

export async function footprintsReport(days: number, now = new Date()) {
  const since = new Date(startOfBusinessDay(now).getTime() - (days - 1) * 24 * 60 * 60 * 1000);
  const inRange = { createdAt: { gte: since } };

  const [visits, steps, dishPages, pages, dishEvents, issues, contacts, slides, orders, bought, menu] = await Promise.all([
    db.siteVisit.findMany({
      where: { startedAt: { gte: since } },
      orderBy: { startedAt: "desc" },
      take: MAX_VISITS,
      select: { id: true, visitorId: true, isReturning: true, startedAt: true, device: true, os: true, browser: true, city: true, region: true, source: true, pageViews: true },
    }),
    // Which visits reached which step
    db.siteVisitEvent.groupBy({ by: ["visitId", "type"], where: inRange }),
    // Dish pages and checkout opened as pages count as those steps too
    db.siteVisitEvent.findMany({
      where: { ...inRange, type: "page_view", OR: [{ path: { startsWith: "/menu/" } }, { path: "/checkout" }] },
      select: { visitId: true, path: true },
    }),
    db.siteVisitEvent.groupBy({ by: ["path"], where: { ...inRange, type: "page_view" }, _count: { _all: true }, orderBy: { _count: { path: "desc" } }, take: 25 }),
    db.siteVisitEvent.groupBy({ by: ["menuItemId", "type"], where: { ...inRange, type: { in: ["dish_view", "add_to_cart"] }, menuItemId: { not: null } }, _count: { _all: true } }),
    db.siteVisitEvent.groupBy({ by: ["label"], where: { ...inRange, type: "checkout_issue" }, _count: { _all: true }, orderBy: { _count: { label: "desc" } }, take: 15 }),
    db.siteVisitEvent.groupBy({ by: ["label"], where: { ...inRange, type: "contact_click" }, _count: { _all: true } }),
    db.siteVisitEvent.groupBy({ by: ["type", "label"], where: { ...inRange, type: { in: ["slide_click", "code_copy"] } }, _count: { _all: true } }),
    db.instantOrder.findMany({ where: { ...PAID, ...inRange, visitId: { not: null } }, select: { visitId: true, totalAmount: true, discount: true } }),
    db.instantOrderItem.groupBy({ by: ["menuItemId"], where: { order: { ...PAID, ...inRange, subscriptionCycleId: null } }, _sum: { quantity: true } }),
    db.menuItem.findMany({ select: { id: true, slug: true, title: true } }),
  ]);

  const dishById = new Map(menu.map((d) => [d.id, d.title]));
  const dishBySlug = new Map(menu.map((d) => [d.slug, d.title]));
  const idBySlug = new Map(menu.map((d) => [d.slug, d.id]));

  // ── what each visit did ──
  const reached = new Map<string, Set<string>>();
  const mark = (visitId: string, step: string) => (reached.get(visitId) ?? reached.set(visitId, new Set()).get(visitId)!).add(step);
  for (const s of steps) mark(s.visitId, s.type);
  for (const p of dishPages) mark(p.visitId, p.path === "/checkout" ? "checkout_start" : "dish_view");
  const paidByVisit = new Map<string, number>();
  for (const o of orders) {
    if (!o.visitId) continue;
    paidByVisit.set(o.visitId, (paidByVisit.get(o.visitId) ?? 0) + Number(o.totalAmount) - Number(o.discount ?? 0));
    mark(o.visitId, "purchase");
  }

  const ids = new Set(visits.map((v) => v.id));
  const count = (step: string) => [...reached.entries()].filter(([id, set]) => ids.has(id) && set.has(step)).length;
  const funnel = [
    { label: "Visited", visits: visits.length },
    { label: "Looked at a dish", visits: count("dish_view") },
    { label: "Added to cart", visits: count("add_to_cart") },
    { label: "Started checkout", visits: count("checkout_start") },
    { label: "Opened payment", visits: count("payment_open") },
    { label: "Paid", visits: count("purchase") },
  ];

  const paidVisits = visits.filter((v) => reached.get(v.id)?.has("purchase"));
  const sales = paidVisits.reduce((n, v) => n + (paidByVisit.get(v.id) ?? 0), 0);
  const visitors = new Set(visits.map((v) => v.visitorId)).size;

  // ── where from, on what ──
  const withOrders = (rows: CountRow[], key: (v: (typeof visits)[number]) => string) =>
    rows.map((r) => ({ ...r, orders: paidVisits.filter((v) => key(v) === r.name).length }));
  const sourceKey = (v: (typeof visits)[number]) => sourceLabel(v.source);
  const placeKey = (v: (typeof visits)[number]) => [v.city, v.region].filter(Boolean).join(", ") || "Unknown";

  // ── when (Lagos time) ──
  const hours = Array<number>(24).fill(0);
  const weekdays = Array<number>(7).fill(0);
  for (const v of visits) {
    const local = new Date(v.startedAt.getTime() + LAGOS_MS);
    hours[local.getUTCHours()] += 1;
    weekdays[local.getUTCDay()] += 1;
  }

  // ── dishes: looked at → added → bought ──
  const dishRows = new Map<string, { id: string; title: string; views: number; adds: number; bought: number }>();
  const dishRow = (id: string) => dishRows.get(id) ?? dishRows.set(id, { id, title: dishById.get(id) ?? "Removed dish", views: 0, adds: 0, bought: 0 }).get(id)!;
  for (const e of dishEvents) {
    if (!e.menuItemId || !dishById.has(e.menuItemId)) continue;
    if (e.type === "dish_view") dishRow(e.menuItemId).views += e._count._all;
    else dishRow(e.menuItemId).adds += e._count._all;
  }
  for (const p of pages) {
    const slug = p.path?.match(/^\/menu\/([^/]+)$/)?.[1];
    const id = slug && idBySlug.get(slug);
    if (id) dishRow(id).views += p._count._all;
  }
  for (const b of bought) if (dishById.has(b.menuItemId)) dishRow(b.menuItemId).bought += b._sum.quantity ?? 0;

  return {
    days,
    capped: visits.length >= MAX_VISITS,
    totals: {
      visitors,
      visits: visits.length,
      pageViews: visits.reduce((n, v) => n + v.pageViews, 0),
      returning: visits.filter((v) => v.isReturning).length,
      orders: paidVisits.length,
      sales,
    },
    funnel,
    devices: tally(visits, (v) => v.device),
    os: tally(visits, (v) => v.os),
    browsers: tally(visits, (v) => v.browser),
    sources: withOrders(tally(visits, sourceKey), sourceKey),
    places: withOrders(tally(visits, placeKey), placeKey).slice(0, 15),
    pages: pages.map((p) => ({ name: pageName(p.path, dishBySlug), path: p.path ?? "/", views: p._count._all })),
    dishes: [...dishRows.values()].sort((a, b) => b.views - a.views || b.bought - a.bought).slice(0, 25),
    issues: issues.map((i) => ({ name: issueText(i.label), count: i._count._all })),
    payments: {
      opened: count("payment_open"),
      cancelled: count("payment_cancel"),
      unconfirmed: count("payment_unconfirmed"),
      paid: count("purchase"),
    },
    contacts: contacts.map((c) => ({ name: c.label ?? "Unknown", count: c._count._all })).sort((a, b) => b.count - a.count),
    slides: (() => {
      const m = new Map<string, { name: string; clicks: number; copies: number }>();
      for (const s of slides) {
        const row = m.get(s.label ?? "") ?? { name: s.label ?? "Unknown", clicks: 0, copies: 0 };
        if (s.type === "slide_click") row.clicks += s._count._all;
        else row.copies += s._count._all;
        m.set(s.label ?? "", row);
      }
      return [...m.values()].sort((a, b) => b.clicks + b.copies - (a.clicks + a.copies));
    })(),
    hours,
    weekdays,
  };
}
export type FootprintsReport = Awaited<ReturnType<typeof footprintsReport>>;

/** The latest visits with every step, for the "Footprints" list. */
export async function recentFootprints(limit = 40) {
  const [visits, menu] = await Promise.all([
    db.siteVisit.findMany({
      orderBy: { lastSeenAt: "desc" },
      take: limit,
      include: { events: { orderBy: { createdAt: "asc" }, take: 80 } },
    }),
    db.menuItem.findMany({ select: { id: true, slug: true, title: true } }),
  ]);
  const paid = visits.length
    ? await db.instantOrder.findMany({ where: { ...PAID, visitId: { in: visits.map((v) => v.id) } }, select: { visitId: true, orderNumber: true, totalAmount: true, discount: true } })
    : [];
  const dishById = new Map(menu.map((d) => [d.id, d.title]));
  const dishBySlug = new Map(menu.map((d) => [d.slug, d.title]));

  return visits.map((v) => {
    const order = paid.find((o) => o.visitId === v.id);
    return {
      id: v.id,
      startedAt: v.startedAt.toISOString(),
      lastSeenAt: v.lastSeenAt.toISOString(),
      device: v.device,
      os: v.os,
      browser: v.browser,
      place: [v.city, v.region].filter(Boolean).join(", ") || null,
      source: sourceLabel(v.source),
      campaign: v.campaign,
      isReturning: v.isReturning,
      signedIn: v.signedIn,
      paid: order ? { orderNumber: order.orderNumber, amount: Number(order.totalAmount) - Number(order.discount ?? 0) } : null,
      steps: v.events.map((e) => ({
        type: e.type,
        text: stepText(e, dishById, dishBySlug),
        at: e.createdAt.toISOString(),
      })),
    };
  });
}
export type RecentFootprint = Awaited<ReturnType<typeof recentFootprints>>[number];

const naira = (n: number) => `₦${n.toLocaleString("en-NG")}`;

/** One step in words, e.g. "Added Jollof Cember (₦3,000)". */
export function stepText(
  e: { type: string; path: string | null; menuItemId: string | null; label: string | null; value: number | null },
  dishById: Map<string, string>,
  dishBySlug: Map<string, string>,
): string {
  const dish = (e.menuItemId && dishById.get(e.menuItemId)) || e.label || "a dish";
  const money = e.value != null ? ` (${naira(e.value)})` : "";
  switch (e.type) {
    case "page_view":
      return pageName(e.path, dishBySlug);
    case "dish_view":
      return `Opened ${dish}`;
    case "add_to_cart":
      return `Added ${dish}${money}`;
    case "checkout_start":
      return `Started checkout${money}`;
    case "checkout_issue":
      return `Checkout problem: ${issueText(e.label)}`;
    case "payment_open":
      return `Opened payment${money}`;
    case "payment_cancel":
      return "Closed payment without paying";
    case "payment_unconfirmed":
      return "Paid, confirmation delayed";
    case "purchase":
      return `Paid${money}`;
    case "slide_click":
      return `Tapped promo: ${e.label ?? ""}`.trim();
    case "code_copy":
      return `Copied code ${e.label ?? ""}`.trim();
    case "contact_click":
      return `Tapped ${e.label ?? "a contact link"}`;
    default:
      return e.type;
  }
}

const MAX_EXPORT = 50_000;
const stamp = (d: Date) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
    .format(d)
    .replace(",", "");

/** One row per visit, for a spreadsheet. */
export async function visitsExport(days: number, now = new Date()) {
  const since = new Date(startOfBusinessDay(now).getTime() - (days - 1) * 24 * 60 * 60 * 1000);
  const visits = await db.siteVisit.findMany({
    where: { startedAt: { gte: since } },
    orderBy: { startedAt: "asc" },
    take: MAX_EXPORT,
    include: { events: { select: { type: true } } },
  });
  const paid = await db.instantOrder.findMany({ where: { ...PAID, createdAt: { gte: since }, visitId: { not: null } }, select: { visitId: true, orderNumber: true, totalAmount: true, discount: true } });
  const orderOf = new Map(paid.map((o) => [o.visitId!, o]));
  const furthest = (types: Set<string>, paidOrder: boolean) =>
    paidOrder ? "Paid" : types.has("payment_open") ? "Opened payment" : types.has("checkout_start") ? "Started checkout" : types.has("add_to_cart") ? "Added to cart" : types.has("dish_view") ? "Looked at a dish" : "Browsed";
  return visits.map((v) => {
    const types = new Set(v.events.map((e) => e.type));
    const o = orderOf.get(v.id);
    return {
      started: stamp(v.startedAt),
      minutes: Math.max(0, Math.round((v.lastSeenAt.getTime() - v.startedAt.getTime()) / 60000)),
      visitor: v.visitorId.slice(0, 8),
      returning: v.isReturning ? "Returning" : "New",
      device: v.device,
      os: v.os,
      browser: v.browser,
      screen: v.screen ?? "",
      city: v.city ?? "",
      region: v.region ?? "",
      country: v.country ?? "",
      source: sourceLabel(v.source),
      medium: v.medium ?? "",
      campaign: v.campaign ?? "",
      landingPage: v.landingPage ?? "",
      pages: v.pageViews,
      steps: v.events.length,
      furthest: furthest(types, !!o),
      order: o?.orderNumber ?? "",
      paid: o ? Number(o.totalAmount) - Number(o.discount ?? 0) : "",
    };
  });
}

/** Every step of every visit, oldest first. */
export async function stepsExport(days: number, now = new Date()) {
  const since = new Date(startOfBusinessDay(now).getTime() - (days - 1) * 24 * 60 * 60 * 1000);
  const [events, menu] = await Promise.all([
    db.siteVisitEvent.findMany({ where: { createdAt: { gte: since } }, orderBy: { createdAt: "asc" }, take: MAX_EXPORT, include: { visit: { select: { visitorId: true, device: true, source: true } } } }),
    db.menuItem.findMany({ select: { id: true, slug: true, title: true } }),
  ]);
  const dishById = new Map(menu.map((d) => [d.id, d.title]));
  const dishBySlug = new Map(menu.map((d) => [d.slug, d.title]));
  return events.map((e) => ({
    at: stamp(e.createdAt),
    visit: e.visitId.slice(0, 8),
    visitor: e.visit.visitorId.slice(0, 8),
    device: e.visit.device,
    source: sourceLabel(e.visit.source),
    step: e.type,
    description: stepText(e, dishById, dishBySlug),
    page: e.path ?? "",
    dish: e.menuItemId ? (dishById.get(e.menuItemId) ?? "") : "",
    amount: e.value ?? "",
  }));
}
