import { createHmac, timingSafeEqual } from "crypto";
import { db } from "./db";
import { DELIVERY_FEE_NAIRA } from "./pricing";
import { businessWhatsApp } from "./whatsapp";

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

function signingSecret(): string {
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

/**
 * Where riders collect from. KITCHEN_LOCATION ("6.4355,3.4567") wins; otherwise the branch address is looked up on
 * Google once and saved on the branch, so it's never looked up again.
 */
export async function pickupPoint(branchId?: string): Promise<{ lat: number; lng: number; name: string; phone: string | null } | null> {
  const branch = branchId
    ? await db.branch.findUnique({ where: { id: branchId } })
    : ((await db.branch.findFirst({ where: { isActive: true }, orderBy: { createdAt: "asc" } })) ?? (await db.branch.findFirst({ orderBy: { createdAt: "asc" } })));

  const fixed = (process.env.KITCHEN_LOCATION || "").split(",").map((n) => Number(n.trim()));
  if (fixed.length === 2 && fixed.every((n) => Number.isFinite(n) && n !== 0)) {
    return { lat: fixed[0], lng: fixed[1], name: branch?.name ?? "De-Foodies City Hub", phone: branch?.phone ?? null };
  }
  if (!branch) return null;
  if (branch.latitude != null && branch.longitude != null) {
    return { lat: branch.latitude, lng: branch.longitude, name: branch.name, phone: branch.phone };
  }
  try {
    const [p] = await geocodeAddress(branch.address);
    await db.branch.update({ where: { id: branch.id }, data: { latitude: p.lat, longitude: p.lng } });
    return { lat: p.lat, lng: p.lng, name: branch.name, phone: branch.phone };
  } catch (err) {
    console.error(`[delivery] Couldn't place branch "${branch.name}" on the map:`, err);
    return null;
  }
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

export interface PricedDelivery {
  feeNaira: number;
  point: DeliveryPoint | null;
  /** "chowdeck": priced for this address. "flat": the standard fee (no location, or Chowdeck didn't answer). */
  source: "chowdeck" | "flat";
}

/**
 * The fee an order is charged. Never throws: if there's no usable location or Chowdeck is down, the customer can
 * still order at the standard flat fee and we book the rider by hand.
 */
export async function priceDelivery(token: string | undefined | null, opts: { branchId?: string; orderKobo?: number } = {}): Promise<PricedDelivery> {
  const loc = verifyLocation(token);
  const point = loc && loc !== "flat" ? loc : null;
  if (!point || !isLiveDeliveryPricing()) return { feeNaira: DELIVERY_FEE_NAIRA, point, source: "flat" };
  try {
    const q = await quoteChowdeck(point, opts);
    return { feeNaira: q.feeNaira, point, source: "chowdeck" };
  } catch {
    return { feeNaira: DELIVERY_FEE_NAIRA, point, source: "flat" };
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
    reference: o.orderNumber,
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
  const fixed = (process.env.KITCHEN_LOCATION || "").split(",").map((n) => Number(n.trim()));
  if (fixed.length === 2 && fixed.every((n) => Number.isFinite(n) && n !== 0)) return { lat: fixed[0], lng: fixed[1] };
  return branch?.latitude != null && branch.longitude != null ? { lat: branch.latitude, lng: branch.longitude } : null;
}

/**
 * Rough door-to-door riding time in Lagos traffic from the straight-line distance: roads are ~1.4× longer than the
 * straight line, ~18 km/h average, plus 5 minutes for pickup and parking. An estimate, shown as one.
 */
export function rideMinutes(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371;
  const rad = (d: number) => (d * Math.PI) / 180;
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  const km = 2 * R * Math.asin(Math.sqrt(h));
  return Math.max(10, Math.round(((km * 1.4) / 18) * 60 + 5));
}
