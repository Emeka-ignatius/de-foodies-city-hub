import { describe, it, expect, vi } from "vitest";

vi.mock("../../lib/db", () => ({ db: {} }));

import { pickFirstOrderOffer, offerLink, type OfferRow } from "../../lib/first-order-offer";

const row = (over: Partial<OfferRow> & { id: string }): OfferRow => ({
  code: "FIRST1K",
  kind: "PROMO",
  firstOrderOnly: true,
  discountType: "FIXED",
  value: 1000,
  maxDiscount: null,
  minOrder: 5000,
  endsAt: null,
  createdAt: new Date("2026-12-01T00:00:00Z"),
  ...over,
});
const live = (...ids: string[]) => new Map(ids.map((id) => [id, { state: "live" as const }]));

describe("pickFirstOrderOffer", () => {
  it("returns null when nothing qualifies", () => {
    expect(pickFirstOrderOffer([], new Map())).toBeNull();
    expect(pickFirstOrderOffer([row({ id: "a" })], new Map([["a", { state: "paused" as const }]]))).toBeNull();
    expect(pickFirstOrderOffer([row({ id: "a" })], new Map())).toBeNull();
  });

  it("ignores codes that are not first-order-only, and referral/reward kinds", () => {
    expect(pickFirstOrderOffer([row({ id: "a", firstOrderOnly: false })], live("a"))).toBeNull();
    expect(pickFirstOrderOffer([row({ id: "a", kind: "REFERRAL" })], live("a"))).toBeNull();
    expect(pickFirstOrderOffer([row({ id: "a", kind: "REWARD" })], live("a"))).toBeNull();
  });

  it("ignores ended, scheduled and used-up codes", () => {
    for (const state of ["ended", "scheduled", "used up"] as const) {
      expect(pickFirstOrderOffer([row({ id: "a" })], new Map([["a", { state }]]))).toBeNull();
    }
  });

  it("describes a live code in plain words, with its end date", () => {
    const o = pickFirstOrderOffer([row({ id: "a", endsAt: new Date("2026-12-31T22:59:59Z") })], live("a"))!;
    expect(o.code).toBe("FIRST1K");
    expect(o.description).toBe("₦1,000 off, on food worth ₦5,000 or more");
    expect(o.endsLabel).toBe("31 Dec");
  });

  it("describes a percent code with its cap", () => {
    const o = pickFirstOrderOffer([row({ id: "a", discountType: "PERCENT", value: 15, maxDiscount: 2000, minOrder: null })], live("a"))!;
    expect(o.description).toBe("15% off, up to ₦2,000");
    expect(o.endsLabel).toBeNull();
  });

  it("takes the newest live one when there are several", () => {
    const rows = [
      row({ id: "old", code: "OLDONE", createdAt: new Date("2026-11-01T00:00:00Z") }),
      row({ id: "new", code: "NEWONE", createdAt: new Date("2026-12-10T00:00:00Z") }),
      row({ id: "paused", code: "NEWEST", createdAt: new Date("2026-12-20T00:00:00Z") }),
    ];
    expect(pickFirstOrderOffer(rows, live("old", "new"))!.code).toBe("NEWONE");
  });

  it("skips a code that couldn't be used in a link", () => {
    expect(pickFirstOrderOffer([row({ id: "a", code: "bad code!" })], live("a"))).toBeNull();
  });
});

describe("offerLink", () => {
  it("opens the menu with the code to apply", () => {
    expect(offerLink("FIRST1K")).toBe("/?code=FIRST1K");
  });
});
