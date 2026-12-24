import { createHmac, timingSafeEqual } from "crypto";
import { db } from "./db";
import { DELIVERY_FEE_NAIRA } from "./pricing";
import { businessWhatsApp } from "./whatsapp";
import { isSoldOut } from "./branch-availability";
import { planDelivery, pickStop, type DeliveryPlan, type RoutableBranch } from "./branch-routing";
import { hoursWithPause, takesOrders } from "./branch-pause";

/**
 * Delivery pricing with Google (address → map point) and Chowdeck (map point → fee, and the rider booking).
 *
 * Cost control for Google: we never call it while the customer is typing. They type the full address and press
 * Search, which makes ONE Geocoding request on our server (the key never reaches the browser). Identical searches
 * are answered from a cache. Chowdeck quotes are free, so those are asked for again whenever we need a fresh one.
 *
 * Server-only: reads secret keys.
 */

// ───────────────────────────── config ─────────────────────────────

// The Postman docs show "api.chowdeck.com//:merchantReference/...", but the live API lives under /merchant
// (checked: /merchant/<ref>/delivery/fee answers 401 without a key, the documented path answers 404).
const CHOWDECK_BASE = (process.env.CHOWDECK_BASE_URL || "https://api.chowdeck.com/merchant").replace(/\/+$/, "");

function googleKey(env: NodeJS.ProcessEnv = process.env): string {
  return (env.GOOGLE_MAPS_API_KEY || env.API_KEY || "").trim();
}

function chowdeckCreds(env: NodeJS.ProcessEnv = process.env) {
  const key = (env.CHOWDECK_SECRET_KEY || "").trim();
  const ref = (env.CHOWDECK_MERCHANT_REF || "").trim();
  return key && ref ? { key, ref } : null;
}

/** True when both Google and Chowdeck are set up, so delivery is priced per address instead of the flat fee. */
export function isLiveDeliveryPricing(env: NodeJS.ProcessEnv = process.env): boolean {
  return !!googleKey(env) && !!chowdeckCreds(env);
}

export function signingSecret(): string {
  const s = process.env.AUTH_SECRET || process.env.BETTER_AUTH_SECRET;
  if (s) return s;
  if (process.env.NODE_ENV === "production") throw new Error("AUTH_SECRET is not set");
  return "de-foodies-city-hub-default-dev-secret-key";
}

// ───────────────────────────── money ─────────────────────────────

/** Chowdeck amounts are in kobo. We charge whole naira, rounded up so we never under-collect. */
export function koboToNaira(kobo: number): number {
  return Math.ceil(kobo / 100);
}

// ───────────────────────────── signed location ─────────────────────────────

export interface DeliveryPoint {
  lat: number;
  lng: number;
  /** Google's tidy version of the address, shown back to the customer */
  label: string;
}

/**
 * The browser gets the point Google found wrapped in a signature, and hands it back when the order is placed.
 * That way the fee is always worked out from a point *we* looked up, and nobody can send a fake location next
 * to the kitchen to pay less. Valid for 6 hours, long enough for a slow checkout.
 */
const TOKEN_TTL_MS = 6 * 60 * 60 * 1000;

function sign(payload: object, now: number): string {
  const body = Buffer.from(JSON.stringify({ ...payload, exp: now + TOKEN_TTL_MS })).toString("base64url");
  const sig = createHmac("sha256", signingSecret()).update(`delivery-point.${body}`).digest("base64url");
  return `${body}.${sig}`;
}

export function signPoint(p: DeliveryPoint, now = Date.now()): string {
  return sign({ lat: p.lat, lng: p.lng, label: p.label }, now);
}

/** Issued only when Google itself is down: lets the customer order at the standard fee instead of being stuck. */
export function signFlatPass(now = Date.now()): string {
  return sign({ flat: true }, now);
}

/** A signed map point, "flat" for a signed standard-fee pass, or null for anything missing, forged or expired. */
export function verifyLocation(token: string | undefined | null, now = Date.now()): DeliveryPoint | "flat" | null {
  if (!token || typeof token !== "string") return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  const expected = createHmac("sha256", signingSecret()).update(`delivery-point.${body}`).digest();
  const given = Buffer.from(sig, "base64url");
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  try {
    const d = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    if (typeof d.exp !== "number" || d.exp < now) return null;
    if (d.flat === true) return "flat";
    if (typeof d.lat !== "number" || typeof d.lng !== "number") return null;
    return { lat: d.lat, lng: d.lng, label: String(d.label ?? "") };
  } catch {
    return null;
  }
}

// ───────────────────────────── Google geocoding ─────────────────────────────

export class AddressLookupError extends Error {
  constructor(
    message: string,
    /** "not_found": nothing matched, the customer should add detail. "unavailable": Google itself failed. */
    readonly kind: "not_found" | "unavailable"
  ) {
    super(message);
  }
}

/** Server memory: the fastest layer, but lost on restart and not shared between server copies. */
const geoCache = new Map<string, { at: number; results: DeliveryPoint[] }>();
const GEO_CACHE_MAX = 500;
/** Google's terms allow keeping geocoded coordinates for up to 30 days. */
export const GEO_CACHE_MS = 30 * 24 * 60 * 60 * 1000;

/** "22 Rd, Festac Town!" and "22 rd festac town" are the same search. */
export const normaliseAddress = (q: string) => q.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const normalise = normaliseAddress;

function remember(key: string, results: DeliveryPoint[], at = Date.now()) {
  if (geoCache.size >= GEO_CACHE_MAX) geoCache.delete(geoCache.keys().next().value!);
  geoCache.set(key, { at, results });
}

function isPointList(v: unknown): v is DeliveryPoint[] {
  return Array.isArray(v) && v.length > 0 && v.every((p) => p && typeof p.lat === "number" && typeof p.lng === "number" && typeof p.label === "string");
}

/** Database layer: survives restarts and is shared, so two customers at the same address cost one Google call. */
async function readStoredLookup(key: string): Promise<DeliveryPoint[] | null> {
  try {
    const row = await db.addressLookup.findUnique({ where: { query: key } });
    if (!row || Date.now() - row.updatedAt.getTime() > GEO_CACHE_MS || !isPointList(row.results)) return null;
    db.addressLookup.update({ where: { id: row.id }, data: { hits: { increment: 1 }, updatedAt: row.updatedAt } }).catch(() => {});
    remember(key, row.results, row.updatedAt.getTime());
    return row.results;
  } catch {
    return null; // cache table missing or DB hiccup: fall through to Google rather than fail the search
  }
}

async function storeLookup(key: string, results: DeliveryPoint[]) {
  remember(key, results);
  try {
    await db.addressLookup.upsert({
      where: { query: key },
      create: { query: key, results: results as unknown as object },
      update: { results: results as unknown as object, hits: 0 },
    });
  } catch {
    /* not fatal: memory still has it */
  }
}

/**
 * One Google Geocoding request for a full typed address, limited to Nigeria. Returns up to 3 places, best first.
 * Throws AddressLookupError when nothing matches or Google can't be reached.
 */
export async function geocodeAddress(
  query: string,
  opts: {
    city?: string;
    /** Runs only when Google is about to be called (not for cached answers), e.g. a per-visitor limit; throw to stop */
    beforeGoogle?: () => Promise<void>;
  } = {}
): Promise<DeliveryPoint[]> {
  const key = googleKey();
  if (!key) throw new AddressLookupError("Address search isn't set up yet.", "unavailable");

  // Typing "12 Admiralty Way" alone can match several cities; nudge it to ours unless they named one.
  const full = opts.city && !normalise(query).includes(normalise(opts.city)) ? `${query}, ${opts.city}` : query;
  const cacheKey = normalise(full);
  const hit = geoCache.get(cacheKey);
  if (hit && Date.now() - hit.at < GEO_CACHE_MS) return hit.results;
  const stored = await readStoredLookup(cacheKey);
  if (stored) return stored;
  await opts.beforeGoogle?.();

  const url = new URL("https://maps.googleapis.com/maps/api/geocode/json");
  url.searchParams.set("address", full);
  url.searchParams.set("components", "country:NG");
  url.searchParams.set("region", "ng");
  url.searchParams.set("key", key);

  let data: { status?: string; results?: { formatted_address: string; geometry: { location: { lat: number; lng: number } } }[] };
  try {
    const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(8000) });
    data = await res.json();
  } catch {
    throw new AddressLookupError("We couldn't reach the map service.", "unavailable");
  }

  if (data.status === "ZERO_RESULTS" || (data.status === "OK" && !data.results?.length)) {
    throw new AddressLookupError("We couldn't find that address. Add your street, area and a landmark, then search again.", "not_found");
  }
  if (data.status !== "OK") {
    console.error(`[delivery] Google geocoding failed: ${data.status}`);
    throw new AddressLookupError("We couldn't reach the map service.", "unavailable");
  }

  const results = data.results!.slice(0, 3).map((r) => ({ lat: r.geometry.location.lat, lng: r.geometry.location.lng, label: r.formatted_address }));
  await storeLookup(cacheKey, results);
  return results;
}

// ───────────────────────────── pickup point ─────────────────────────────

/** KITCHEN_LOCATION ("6.4355,3.4567"), the old single-kitchen setting. Null when unset or malformed. */
function fixedKitchen(): { lat: number; lng: number } | null {
  const fixed = (process.env.KITCHEN_LOCATION || "").split(",").map((n) => Number(n.trim()));
  return fixed.length === 2 && fixed.every((n) => Number.isFinite(n) && n !== 0) ? { lat: fixed[0], lng: fixed[1] } : null;
}

/**
 * Where riders collect from. The branch's own map pin (set on the admin Branches page) wins. A branch without one
 * falls back to KITCHEN_LOCATION if it's the main (first) branch, and otherwise its address is looked up on Google
 * once and saved on the branch, so it's never looked up again.
 */
export async function pickupPoint(
  branchId?: string,
  known?: { id: string; name: string; address: string; phone: string | null; latitude: number | null; longitude: number | null; createdAt: Date }
): Promise<{ lat: number; lng: number; name: string; phone: string | null } | null> {
  const branch =
    known ??
    (branchId
      ? await db.branch.findUnique({ where: { id: branchId } })
      : ((await db.branch.findFirst({ where: { isActive: true }, orderBy: { createdAt: "asc" } })) ?? (await db.branch.findFirst({ orderBy: { createdAt: "asc" } }))));

  if (branch?.latitude != null && branch.longitude != null) {
    return { lat: branch.latitude, lng: branch.longitude, name: branch.name, phone: branch.phone };
  }
  const fixed = fixedKitchen();
  if (fixed && (!branch || (await isMainBranch(branch.id)))) {
    return { ...fixed, name: branch?.name ?? "De-Foodies City Hub", phone: branch?.phone ?? null };
  }
  if (!branch) return null;
  try {
    const [p] = await geocodeAddress(branch.address);
    await db.branch.update({ where: { id: branch.id }, data: { latitude: p.lat, longitude: p.lng } });
    return { lat: p.lat, lng: p.lng, name: branch.name, phone: branch.phone };
  } catch (err) {
    console.error(`[delivery] Couldn't place branch "${branch.name}" on the map:`, err);
    return null;
  }
}

/** The first branch ever created: the original kitchen, where KITCHEN_LOCATION belongs. */
async function isMainBranch(branchId: string): Promise<boolean> {
  const first = await db.branch.findFirst({ orderBy: { createdAt: "asc" }, select: { id: true } });
  return first?.id === branchId;
}

// ───────────────────────────── which kitchen cooks it ─────────────────────────────

/**
 * Every open-for-business branch with its distance to this point and whether it can cook these dishes. Unpinned
 * branches are placed once (see pickupPoint), so this is database reads after the first time.
 */
export async function routableBranches(point: { lat: number; lng: number }, menuItemIds: string[], now = new Date()): Promise<RoutableBranch[]> {
  const ids = [...new Set(menuItemIds)];
  const [branches, items, rows] = await Promise.all([
    db.branch.findMany({ where: { isActive: true }, orderBy: { createdAt: "asc" } }).then((rows) => rows.filter((b) => takesOrders(b, now))),
    ids.length ? db.menuItem.findMany({ where: { id: { in: ids } }, select: { id: true, isAvailable: true } }) : Promise.resolve([]),
    ids.length ? db.branchMenuItem.findMany({ where: { menuItemId: { in: ids } }, select: { branchId: true, menuItemId: true, isAvailableAtBranch: true, soldOutUntil: true } }) : Promise.resolve([]),
  ]);
  const everywhereOk = ids.every((id) => items.find((m) => m.id === id)?.isAvailable);

  return Promise.all(
    branches.map(async (b) => {
      const mine = rows.filter((r) => r.branchId === b.id);
      const onMenu = everywhereOk && mine.every((r) => r.isAvailableAtBranch);
      const from = await pickupPoint(b.id, b);
      return {
        id: b.id,
        name: b.name,
        hours: hoursWithPause(b, now),
        km: from ? roadKm(from, point) : null,
        canCookLater: onMenu,
        canCookNow: onMenu && !mine.some((r) => isSoldOut(r.soldOutUntil, now)),
      };
    })
  );
}

export async function deliveryPlan(point: { lat: number; lng: number }, menuItemIds: string[], now = new Date()): Promise<DeliveryPlan> {
  return planDelivery(await routableBranches(point, menuItemIds, now), now);
}

// ───────────────────────────── Chowdeck ─────────────────────────────

export class CourierError extends Error {}

async function chowdeck<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<T> {
  const creds = chowdeckCreds();
  if (!creds) throw new CourierError("Chowdeck isn't set up (CHOWDECK_SECRET_KEY / CHOWDECK_MERCHANT_REF).");
  let res: Response;
  try {
    res = await fetch(`${CHOWDECK_BASE}${path.replace(":merchant", encodeURIComponent(creds.ref))}`, {
      method,
      headers: { Authorization: `Bearer ${creds.key}`, "Content-Type": "application/json", Accept: "application/json" },
      body: body ? JSON.stringify(body) : undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new CourierError("Couldn't reach Chowdeck.");
  }
  const text = await res.text().catch(() => "");
  let json: { status?: string; message?: string; data?: T } | null = null;
  try {
    json = JSON.parse(text);
  } catch {
    /* not JSON (e.g. an empty 404) */
  }
  if (!res.ok || !json || json.status === "error" || json.data == null) {
    const msg = json?.message || `HTTP ${res.status}${text ? ` ${text.slice(0, 200)}` : " (empty reply)"}`;
    console.error(`[delivery] Chowdeck ${method} ${path} failed (HTTP ${res.status}): ${msg}`);
    throw new CourierError(`Chowdeck: ${msg}`);
  }
  return json.data;
}

export interface DeliveryQuote {
  /** Chowdeck's id for this price; booking a rider needs it */
  feeId: number;
  /** What the customer pays, in naira */
  feeNaira: number;
}

/** Chowdeck's price from the kitchen to this point. Free to call. */
export async function quoteChowdeck(to: { lat: number; lng: number }, opts: { branchId?: string; orderKobo?: number } = {}): Promise<DeliveryQuote> {
  const from = await pickupPoint(opts.branchId);
  if (!from) throw new CourierError("The kitchen's pickup location isn't set (KITCHEN_LOCATION or the branch address).");
  const d = await chowdeck<{ id: number; total_amount: number }>("POST", "/:merchant/delivery/fee", {
    source_address: { latitude: String(from.lat), longitude: String(from.lng) },
    destination_address: { latitude: String(to.lat), longitude: String(to.lng) },
    estimated_order_amount: opts.orderKobo ?? 0,
  });
  if (typeof d.id !== "number" || typeof d.total_amount !== "number" || d.total_amount <= 0) throw new CourierError("Chowdeck returned no price.");
  return { feeId: d.id, feeNaira: koboToNaira(d.total_amount) };
}

// ───────────────────────────── our own rider ─────────────────────────────

/** Who takes the food: Chowdeck (booked through their API) or our own rider (we send them ourselves). */
export type CourierId = "chowdeck" | "own";
export const COURIER_IDS = ["chowdeck", "own"] as const;

export interface RiderBand {
  /** Up to this many road kilometres (Infinity for "and beyond") */
  maxKm: number;
  feeNaira: number;
}

/** Default bands for our own rider. Override with OWN_RIDER_BANDS, e.g. "5:2000,10:3500,20:4500,*:5500". */
export const DEFAULT_RIDER_BANDS = "5:2000,10:3500,20:4500,*:5500";

/**
 * Reads OWN_RIDER_BANDS: "km:fee" pairs, smallest first, "*" for everything further. Leave the "*" band out to not
 * offer our rider past the last distance. "off" switches our rider off entirely; unset or empty uses the defaults.
 */
export function parseRiderBands(raw: string | undefined = process.env.OWN_RIDER_BANDS): RiderBand[] {
  const text = raw?.trim() || DEFAULT_RIDER_BANDS;
  if (/^(off|none|0|false)$/i.test(text)) return [];
  const bands: RiderBand[] = [];
  for (const part of text.split(",")) {
    const [km, fee] = part.split(":").map((x) => x.trim());
    const maxKm = km === "*" ? Infinity : Number(km);
    const feeNaira = Number(fee);
    if (!(maxKm > 0) || !Number.isInteger(feeNaira) || feeNaira <= 0) {
      console.error(`[delivery] Ignoring OWN_RIDER_BANDS: "${part}" isn't "km:fee". Using the defaults.`);
      return parseRiderBands(DEFAULT_RIDER_BANDS);
    }
    bands.push({ maxKm, feeNaira });
  }
  return bands.sort((a, b) => a.maxKm - b.maxKm);
}

/** Our rider's price for this road distance, or null when it's further than our rider goes. */
export function ownRiderFee(km: number, bands: RiderBand[] = parseRiderBands()): number | null {
  return bands.find((b) => km <= b.maxKm)?.feeNaira ?? null;
}

/** Straight-line kilometres between two map points. */
export function straightKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371;
  const rad = (d: number) => (d * Math.PI) / 180;
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Lagos roads wind: a rider covers roughly 1.4× the straight line. Rounded to 0.1 km. */
export function roadKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  return Math.round(straightKm(a, b) * 1.4 * 10) / 10;
}

export interface CourierChoice {
  id: CourierId;
  feeNaira: number;
  /** Shown to the customer, e.g. "Chowdeck" / "De-Foodies rider" */
  label: string;
}

export const COURIER_NAMES: Record<CourierId, string> = { chowdeck: "Chowdeck", own: "De-Foodies rider" };

/**
 * Every way we can deliver to this point, cheapest first. Chowdeck is asked live (free); our rider's price comes
 * from the distance bands. Either can be missing: Chowdeck down, or the address is past our rider's last band.
 */
export async function deliveryChoices(point: { lat: number; lng: number }, opts: { branchId?: string; orderKobo?: number } = {}): Promise<{ choices: CourierChoice[]; km: number | null }> {
  const from = await pickupPoint(opts.branchId);
  const km = from ? roadKm(from, point) : null;
  const choices: CourierChoice[] = [];
  const [chow] = await Promise.allSettled([isLiveDeliveryPricing() ? quoteChowdeck(point, opts) : Promise.reject(new Error("off"))]);
  if (chow.status === "fulfilled") choices.push({ id: "chowdeck", feeNaira: chow.value.feeNaira, label: COURIER_NAMES.chowdeck });
  const own = km != null ? ownRiderFee(km) : null;
  if (own != null) choices.push({ id: "own", feeNaira: own, label: COURIER_NAMES.own });
  return { choices: choices.sort((a, b) => a.feeNaira - b.feeNaira), km };
}

export interface PricedDelivery {
  feeNaira: number;
  point: DeliveryPoint | null;
  /** The kitchen that cooks it, when the order was routed. Null = the branch the order was sent with (old path). */
  branchId?: string | null;
  /** Set when the customer chose to have it cooked later, at a branch that opens then */
  scheduledFor?: Date | null;
  /** Routing found no kitchen open now and the customer asked for "now": when and where it could be cooked instead */
  closedNow?: { branchName: string; at: Date } | null;
  /** Who will deliver: Chowdeck or our own rider. Null when the standard fee applies (no location, nobody priced it). */
  courier: CourierId | null;
  /** "chowdeck"/"own": priced for this address. "flat": the standard fee. */
  source: CourierId | "flat";
}

/**
 * The fee an order is charged, with the courier the customer picked. Never throws: if the pick isn't available any
 * more (Chowdeck down, address past our rider's range) the other courier is used, and failing both, the standard
 * flat fee, so nobody is stopped from ordering.
 */
export async function priceDelivery(
  token: string | undefined | null,
  opts: {
    branchId?: string;
    orderKobo?: number;
    courier?: CourierId | null;
    /** Route to the nearest kitchen that can cook these dishes (normal checkout). Left out: use branchId. */
    route?: { menuItemIds: string[]; when?: "now" | "later" };
  } = {}
): Promise<PricedDelivery> {
  const loc = verifyLocation(token);
  const point = loc && loc !== "flat" ? loc : null;
  const flat: PricedDelivery = { feeNaira: DELIVERY_FEE_NAIRA, point, courier: null, source: "flat" };
  if (!point) return flat;

  let routed: { branchId: string; scheduledFor: Date | null } | null = null;
  if (opts.route) {
    try {
      const plan = await deliveryPlan(point, opts.route.menuItemIds);
      const pick = pickStop(plan, opts.route.when);
      if (pick) routed = { branchId: pick.stop.branchId, scheduledFor: pick.at };
      else if (plan.later) return { ...flat, closedNow: { branchName: plan.later.branchName, at: plan.later.at } };
    } catch (err) {
      console.error("[delivery] Couldn't route the order to a branch:", err);
    }
  }
  const withRoute = (p: PricedDelivery): PricedDelivery => (routed ? { ...p, branchId: routed.branchId, scheduledFor: routed.scheduledFor } : p);
  if (!isLiveDeliveryPricing()) return withRoute(flat);
  try {
    const { choices } = await deliveryChoices(point, { ...opts, branchId: routed?.branchId ?? opts.branchId });
    const pick = choices.find((c) => c.id === opts.courier) ?? choices.find((c) => c.id === "chowdeck") ?? choices[0];
    return withRoute(pick ? { feeNaira: pick.feeNaira, point, courier: pick.id, source: pick.id } : flat);
  } catch {
    return withRoute(flat);
  }
}

/** Book a Chowdeck rider for a paid delivery order. Gets a fresh quote first (an old one may have expired). */
export async function bookChowdeck(o: {
  orderNumber: string;
  branchId: string;
  lat: number;
  lng: number;
  address: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string | null;
  orderKobo: number;
  note?: string | null;
  /** Our reference for Chowdeck. Defaults to the order number; a rebook after a cancelled ride needs a new one. */
  reference?: string;
}): Promise<{ reference: string; status: string; priceNaira: number }> {
  const from = await pickupPoint(o.branchId);
  const quote = await quoteChowdeck({ lat: o.lat, lng: o.lng }, { branchId: o.branchId, orderKobo: o.orderKobo });
  const kitchenPhone = (from?.phone || businessWhatsApp()).replace(/[^\d+]/g, "");
  if (!kitchenPhone) throw new CourierError("Set the branch phone number so the rider can call the kitchen.");

  const d = await chowdeck<{ reference: string; status: string; delivery_price?: number }>("POST", "/:merchant/delivery", {
    destination_contact: { name: o.customerName, phone: o.customerPhone, ...(o.customerEmail && !o.customerEmail.endsWith("@preorder.defoodiescityhub.com") ? { email: o.customerEmail } : {}), country_code: "NG" },
    source_contact: { name: from?.name ?? "De-Foodies City Hub", phone: kitchenPhone, country_code: "NG" },
    // Create Delivery has no address field: the rider reads the full typed address (flat, gate, landmark) here.
    customer_delivery_note: [`Deliver to: ${o.address}`, o.note].filter(Boolean).join(" · ").slice(0, 500),
    customer_vendor_note: `De-Foodies order ${o.orderNumber}. Hot food, keep upright.`,
    fee_id: quote.feeId,
    item_type: "food",
    user_action: "sending",
    reference: o.reference ?? o.orderNumber,
    estimated_order_amount: o.orderKobo,
  });
  return { reference: d.reference, status: d.status, priceNaira: d.delivery_price ? koboToNaira(d.delivery_price) : quote.feeNaira };
}

/** Latest status of a booked delivery: received, awaiting_pickup, in_transit, arrived, success, rejected… */
export async function chowdeckStatus(reference: string): Promise<{ status: string; riderName: string | null; riderPhone: string | null }> {
  const d = await chowdeck<{ status: string; driver?: { first_name?: string; last_name?: string; phone?: string } | null }>("GET", `/delivery/${encodeURIComponent(reference)}`);
  const name = [d.driver?.first_name, d.driver?.last_name].filter(Boolean).join(" ").trim();
  return { status: String(d.status ?? ""), riderName: name || null, riderPhone: d.driver?.phone || null };
}

/** What a Chowdeck status means for our order. Null = no change on our side. */
export function courierStepFor(status: string): "OUT_FOR_DELIVERY" | "DELIVERED" | null {
  if (status === "in_transit" || status === "arrived") return "OUT_FOR_DELIVERY";
  if (status === "success" || status === "delivered" || status === "completed") return "DELIVERED";
  return null;
}

/** Customer-facing words for Chowdeck's statuses. */
export function courierLabel(status: string | null | undefined): string | null {
  switch (status) {
    case "preparing":
    case "received":
      return "Rider requested";
    case "awaiting_pickup":
      return "Rider heading to the kitchen";
    case "in_transit":
      return "Rider on the way to you";
    case "arrived":
      return "Rider has arrived";
    case "success":
    case "delivered":
    case "completed":
      return "Delivered";
    case "rejected":
      return "Finding another rider";
    default:
      return status ? status.replace(/_/g, " ") : null;
  }
}

/** Kitchen point if we already know it: never triggers a Google lookup (safe on every tracking refresh). */
export function knownPickupPoint(branch: { latitude: number | null; longitude: number | null } | null): { lat: number; lng: number } | null {
  if (branch?.latitude != null && branch.longitude != null) return { lat: branch.latitude, lng: branch.longitude };
  return fixedKitchen();
}

/**
 * Rough door-to-door riding time in Lagos traffic from the straight-line distance: roads are ~1.4× longer than the
 * straight line, ~18 km/h average, plus 5 minutes for pickup and parking. An estimate, shown as one.
 */
export function rideMinutes(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  return Math.max(10, Math.round(((straightKm(a, b) * 1.4) / 18) * 60 + 5));
}
