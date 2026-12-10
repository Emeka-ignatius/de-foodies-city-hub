import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";

vi.mock("../../lib/db", () => ({ db: { branch: { findUnique: vi.fn(), findFirst: vi.fn() } } }));

import { ownRiderFee, parseRiderBands, priceDelivery, roadKm, signPoint, signFlatPass } from "../../lib/delivery-pricing";
import { DELIVERY_FEE_NAIRA } from "../../lib/pricing";

const kitchen = { lat: 6.5867841, lng: 3.2902513 }; // Idimu
const festac = { lat: 6.4667, lng: 3.2833, label: "Festac Town, Lagos" };
const nextDoor = { lat: 6.5875, lng: 3.2905, label: "Olugbede St, Idimu" };

/** Chowdeck's fee endpoint answering with this many kobo (or failing when null). */
function chowdeckAnswers(kobo: number | null) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () =>
      kobo == null
        ? new Response("", { status: 500 })
        : new Response(JSON.stringify({ status: "success", data: { id: 1, total_amount: kobo } }), { status: 200 })
    )
  );
}

beforeEach(() => {
  vi.stubEnv("KITCHEN_LOCATION", `${kitchen.lat},${kitchen.lng}`);
  vi.stubEnv("CHOWDECK_SECRET_KEY", "sk");
  vi.stubEnv("CHOWDECK_MERCHANT_REF", "ref");
  vi.stubEnv("GOOGLE_MAPS_API_KEY", "g");
  vi.stubEnv("OWN_RIDER_BANDS", "");
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("our rider's distance bands", () => {
  it("uses the agreed defaults: ₦2,000 / ₦3,500 / ₦4,500 / ₦5,500", () => {
    const bands = parseRiderBands(undefined);
    expect(ownRiderFee(3, bands)).toBe(2000);
    expect(ownRiderFee(5, bands)).toBe(2000);
    expect(ownRiderFee(5.1, bands)).toBe(3500);
    expect(ownRiderFee(15, bands)).toBe(4500);
    expect(ownRiderFee(45, bands)).toBe(5500);
  });

  it("reads custom bands, and stops offering our rider past the last one when there's no '*'", () => {
    const bands = parseRiderBands("8:1200, 3:700");
    expect(ownRiderFee(2, bands)).toBe(700);
    expect(ownRiderFee(7, bands)).toBe(1200);
    expect(ownRiderFee(9, bands)).toBeNull();
  });

  it("can be switched off, and falls back to the defaults on a typo", () => {
    expect(parseRiderBands("off")).toEqual([]);
    expect(ownRiderFee(2, parseRiderBands("5-1000"))).toBe(2000);
  });

  it("measures road distance as ~1.4× the straight line", () => {
    const km = roadKm(kitchen, festac); // ~13 km straight
    expect(km).toBeGreaterThan(15);
    expect(km).toBeLessThan(22);
  });
});

describe("pricing the courier the customer picked", () => {
  it("charges our rider's band when they pick our rider", async () => {
    chowdeckAnswers(720000); // Chowdeck wants ₦7,200
    const r = await priceDelivery(signPoint(festac), { courier: "own" });
    expect(r).toMatchObject({ courier: "own", source: "own", feeNaira: 4500 });
  });

  it("charges Chowdeck's live quote when they pick Chowdeck", async () => {
    chowdeckAnswers(720000);
    expect(await priceDelivery(signPoint(festac), { courier: "chowdeck" })).toMatchObject({ courier: "chowdeck", feeNaira: 7200 });
  });

  it("uses our rider when Chowdeck is down, so the order still goes through", async () => {
    chowdeckAnswers(null);
    expect(await priceDelivery(signPoint(nextDoor), { courier: "chowdeck" })).toMatchObject({ courier: "own", feeNaira: 2000 });
  });

  it("uses Chowdeck when the address is past our rider's range", async () => {
    vi.stubEnv("OWN_RIDER_BANDS", "5:1000");
    chowdeckAnswers(720000);
    expect(await priceDelivery(signPoint(festac), { courier: "own" })).toMatchObject({ courier: "chowdeck", feeNaira: 7200 });
  });

  it("falls back to the standard fee when nobody can price it", async () => {
    vi.stubEnv("OWN_RIDER_BANDS", "off");
    chowdeckAnswers(null);
    expect(await priceDelivery(signPoint(festac), { courier: "own" })).toMatchObject({ courier: null, source: "flat", feeNaira: DELIVERY_FEE_NAIRA });
    expect(await priceDelivery(signFlatPass(), { courier: "own" })).toMatchObject({ courier: null, feeNaira: DELIVERY_FEE_NAIRA });
  });
});
