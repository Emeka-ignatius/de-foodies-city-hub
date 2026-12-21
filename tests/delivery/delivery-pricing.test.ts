import { describe, it, expect, vi, afterEach } from "vitest";

vi.mock("../../lib/db", () => ({ db: {} }));

import { courierLabel, courierStepFor, isLiveDeliveryPricing, knownPickupPoint, koboToNaira, rideMinutes, priceDelivery, signFlatPass, signPoint, verifyLocation } from "../../lib/delivery-pricing";
import { computePayable, DELIVERY_FEE_NAIRA } from "../../lib/pricing";

const point = { lat: 6.4281, lng: 3.4219, label: "Adeola Odeku St, Victoria Island, Lagos" };

afterEach(() => vi.unstubAllEnvs());

describe("signed delivery location", () => {
  it("round-trips a point our server signed", () => {
    expect(verifyLocation(signPoint(point))).toEqual(point);
  });

  it("rejects a point whose coordinates were changed (e.g. moved next to the kitchen to pay less)", () => {
    const [body, sig] = signPoint(point).split(".");
    const forged = JSON.parse(Buffer.from(body, "base64url").toString());
    forged.lat = 6.6;
    const tampered = `${Buffer.from(JSON.stringify(forged)).toString("base64url")}.${sig}`;
    expect(verifyLocation(tampered)).toBeNull();
  });

  it("rejects expired, missing and made-up tokens, including a bare 'flat'", () => {
    const old = signPoint(point, Date.now() - 7 * 60 * 60 * 1000);
    for (const t of [old, "", null, undefined, "flat", "abc.def", "x"]) expect(verifyLocation(t as string)).toBeNull();
  });

  it("recognises the standard-fee pass only when we signed it", () => {
    expect(verifyLocation(signFlatPass())).toBe("flat");
  });
});

describe("delivery fee", () => {
  it("rounds Chowdeck's kobo up to whole naira so we never under-collect", () => {
    expect(koboToNaira(80000)).toBe(800);
    expect(koboToNaira(80001)).toBe(801);
  });

  it("charges the fee saved on the order, and the standard fee on older orders", () => {
    expect(computePayable("10000", "DELIVERY", 2350).deliveryFee).toBe("2350.00");
    expect(computePayable("10000", "DELIVERY", null).deliveryFee).toBe(`${DELIVERY_FEE_NAIRA}.00`);
    expect(computePayable("10000", "PICKUP", 2350).deliveryFee).toBe("0.00");
    // the amount Paystack must report: 10,000 + 750 VAT + 2,350
    expect(computePayable("10000", "DELIVERY", 2350).totalKobo).toBe(1_310_000);
  });

  it("is only live when Google and Chowdeck are both configured", () => {
    const env = { CHOWDECK_SECRET_KEY: "sk", CHOWDECK_MERCHANT_REF: "ref", GOOGLE_MAPS_API_KEY: "g" } as unknown as NodeJS.ProcessEnv;
    expect(isLiveDeliveryPricing(env)).toBe(true);
    expect(isLiveDeliveryPricing({ ...env, GOOGLE_MAPS_API_KEY: "" } as NodeJS.ProcessEnv)).toBe(false);
    expect(isLiveDeliveryPricing({ ...env, API_KEY: "g", GOOGLE_MAPS_API_KEY: "" } as NodeJS.ProcessEnv)).toBe(true);
    expect(isLiveDeliveryPricing({ ...env, CHOWDECK_MERCHANT_REF: "" } as NodeJS.ProcessEnv)).toBe(false);
  });

  it("falls back to the standard fee instead of failing when pricing isn't available", async () => {
    vi.stubEnv("CHOWDECK_SECRET_KEY", "");
    vi.stubEnv("CHOWDECK_MERCHANT_REF", "");
    expect(await priceDelivery(signPoint(point))).toMatchObject({ feeNaira: DELIVERY_FEE_NAIRA, source: "flat" });
    expect(await priceDelivery(signFlatPass())).toMatchObject({ feeNaira: DELIVERY_FEE_NAIRA, point: null });
  });
});

describe("Chowdeck tracking", () => {
  it("moves our order forward only on the statuses that mean the food has left or arrived", () => {
    expect(courierStepFor("awaiting_pickup")).toBeNull();
    expect(courierStepFor("in_transit")).toBe("OUT_FOR_DELIVERY");
    expect(courierStepFor("arrived")).toBe("OUT_FOR_DELIVERY");
    expect(courierStepFor("success")).toBe("DELIVERED");
    expect(courierStepFor("rejected")).toBeNull();
  });

  it("explains Chowdeck's statuses in plain words", () => {
    expect(courierLabel("in_transit")).toBe("Rider on the way to you");
    expect(courierLabel("some_new_status")).toBe("some new status");
    expect(courierLabel(null)).toBeNull();
  });

  it("estimates the ride from the distance, never under 10 minutes", () => {
    const vi_ = { lat: 6.4281, lng: 3.4219 };
    const ikeja = { lat: 6.6018, lng: 3.3515 };
    expect(rideMinutes(vi_, vi_)).toBe(10);
    const m = rideMinutes(vi_, ikeja); // ~21 km straight line
    expect(m).toBeGreaterThan(80);
    expect(m).toBeLessThan(120);
  });

  it("uses the branch's own pin first, KITCHEN_LOCATION only for a branch without one, never a lookup", () => {
    expect(knownPickupPoint({ latitude: 6.4, longitude: 3.4 })).toEqual({ lat: 6.4, lng: 3.4 });
    vi.stubEnv("KITCHEN_LOCATION", "6.5,3.3");
    // With several branches, one setting can't be every kitchen's location: a pinned branch keeps its own.
    expect(knownPickupPoint({ latitude: 6.4, longitude: 3.4 })).toEqual({ lat: 6.4, lng: 3.4 });
    expect(knownPickupPoint({ latitude: null, longitude: null })).toEqual({ lat: 6.5, lng: 3.3 });
    vi.stubEnv("KITCHEN_LOCATION", "");
    expect(knownPickupPoint({ latitude: null, longitude: null })).toBeNull();
  });
});
