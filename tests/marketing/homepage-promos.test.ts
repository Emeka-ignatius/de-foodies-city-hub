import { beforeEach, describe, expect, it, vi } from "vitest";
import { lagosWeekday, seasonStatus, slideStatus } from "../../lib/homepage-promo-rules";
import { SeasonInputSchema, SlideInputSchema } from "../../lib/schemas/homepage-promos";

vi.mock("../../lib/db", () => ({
  db: {
    siteSettings: { findUnique: vi.fn() },
    promoSlide: { findMany: vi.fn() },
    season: { findMany: vi.fn() },
    promoCode: { findMany: vi.fn() },
    instantOrder: { groupBy: vi.fn() },
  },
}));

import { db } from "../../lib/db";
import { getHomepagePromos } from "../../lib/homepage-promos";

// Saturday 26 Dec 2026, 10:00 in Lagos
const SAT = new Date("2026-12-26T09:00:00Z");
const base = { isActive: true, startsAt: null, endsAt: null, weekdays: [] as number[], promoCodeId: null as string | null };

describe("when a slide shows", () => {
  it("uses the Lagos day, not the server's", () => {
    // 23:30 UTC on Friday is already Saturday 00:30 in Lagos
    expect(lagosWeekday(new Date("2026-12-25T23:30:00Z"))).toBe(6);
  });

  it("shows a live slide, and explains every reason one doesn't", () => {
    expect(slideStatus(base, SAT, true, null)).toBe("Live");
    expect(slideStatus({ ...base, isActive: false }, SAT, true, null)).toBe("Paused");
    expect(slideStatus({ ...base, endsAt: new Date("2026-12-25T22:59:59Z") }, SAT, true, null)).toBe("Ended");
    expect(slideStatus({ ...base, startsAt: new Date("2026-12-27T00:00:00Z") }, SAT, true, null)).toBe("Scheduled");
    expect(slideStatus(base, SAT, false, null)).toBe("Hidden");
  });

  it("shows a weekend-only slide on Saturday and Sunday only", () => {
    const weekend = { ...base, weekdays: [0, 6] };
    expect(slideStatus(weekend, SAT, true, null)).toBe("Live");
    expect(slideStatus(weekend, new Date("2026-12-28T09:00:00Z"), true, null)).toBe("Not today");
  });

  it("hides a slide once its promo code stops working", () => {
    const withCode = { ...base, promoCodeId: "p1" };
    expect(slideStatus(withCode, SAT, true, true)).toBe("Live");
    expect(slideStatus(withCode, SAT, true, false)).toBe("Code not live");
  });
});

describe("when a season shows", () => {
  const xmas = { isActive: true, startsAt: null, endsAt: new Date("2027-01-06T22:59:59.999Z"), autoHideAtEnd: true };
  it("shows until its end date, then hides by itself", () => {
    expect(seasonStatus(xmas, SAT)).toBe("Live");
    expect(seasonStatus(xmas, new Date("2027-01-07T00:00:00Z"))).toBe("Ended");
    expect(seasonStatus({ ...xmas, autoHideAtEnd: false }, new Date("2027-01-07T00:00:00Z"))).toBe("Live");
    expect(seasonStatus({ ...xmas, isActive: false }, SAT)).toBe("Off");
  });
});

describe("slide form", () => {
  const ok = {
    tag: "", headline: "Jollof Cember", highlight: "", body: "", promoCodeId: null, ctaLabel: "Order now", ctaType: "URL" as const,
    ctaTarget: "/catering", priceLabel: "", showEndDate: false, imageUrl: "", theme: "MAROON" as const, startsOn: null, endsOn: null, weekdays: [],
  };
  it("accepts a page on the site or an https link, never a script", () => {
    expect(SlideInputSchema.safeParse(ok).success).toBe(true);
    expect(SlideInputSchema.safeParse({ ...ok, ctaTarget: "https://wa.me/234" }).success).toBe(true);
    expect(SlideInputSchema.safeParse({ ...ok, ctaTarget: "javascript:alert(1)" }).success).toBe(false);
    expect(SlideInputSchema.safeParse({ ...ok, ctaTarget: "//evil.example" }).success).toBe(false);
  });
  it("only takes photos uploaded here", () => {
    expect(SlideInputSchema.safeParse({ ...ok, imageUrl: "https://abc.public.blob.vercel-storage.com/dishes/a.png" }).success).toBe(true);
    expect(SlideInputSchema.safeParse({ ...ok, imageUrl: "https://example.com/a.png" }).success).toBe(false);
  });
  it("turns blank optional fields into nothing", () => {
    const r = SlideInputSchema.parse(ok);
    expect(r.tag).toBeNull();
    expect(r.body).toBeNull();
  });
  it("won't save a season with the same dish twice", () => {
    const season = { name: "Christmas 2026", title: "Christmas specials", chipLabel: "Christmas", badgeLabel: "CHRISTMAS", bentoTag: "", bentoTitle: "", bentoText: "", bentoCtaLabel: "", bentoImageUrl: "", startsOn: null, endsOn: "2027-01-06", autoHideAtEnd: true };
    expect(SeasonInputSchema.safeParse({ ...season, dishes: [{ menuItemId: "a", badgeLabel: "" }] }).success).toBe(true);
    expect(SeasonInputSchema.safeParse({ ...season, dishes: [{ menuItemId: "a", badgeLabel: "" }, { menuItemId: "a", badgeLabel: "" }] }).success).toBe(false);
  });
});

describe("what the homepage gets", () => {
  const slide = (over: Record<string, unknown>) => ({
    id: "s", tag: null, headline: "H", highlight: null, body: null, promoCodeId: null, ctaLabel: null, ctaType: "URL", ctaTarget: null,
    priceLabel: null, showEndDate: false, imageUrl: null, theme: "MAROON", isActive: true, startsAt: null, endsAt: null, weekdays: [], sortOrder: 1, ...over,
  });

  beforeEach(() => {
    vi.mocked(db.siteSettings.findUnique).mockResolvedValue(null as never);
    vi.mocked(db.season.findMany).mockResolvedValue([] as never);
    vi.mocked(db.promoCode.findMany).mockResolvedValue([
      { id: "live", code: "FOODIESFAM", isActive: true, startsAt: null, endsAt: new Date("2026-12-31T22:59:59Z"), maxUses: null },
      { id: "full", code: "GONE", isActive: true, startsAt: null, endsAt: null, maxUses: 1 },
    ] as never);
    vi.mocked(db.instantOrder.groupBy).mockResolvedValue([{ promoCodeId: "full", _count: { _all: 1 } }] as never);
  });

  it("takes the code text from the code itself and drops slides whose code is used up", async () => {
    vi.mocked(db.promoSlide.findMany).mockResolvedValue([slide({ id: "a", promoCodeId: "live", showEndDate: true }), slide({ id: "b", promoCodeId: "full" })] as never);
    const r = await getHomepagePromos(SAT);
    expect(r.slides.map((s) => s.id)).toEqual(["a"]);
    expect(r.slides[0]).toMatchObject({ code: "FOODIESFAM", endsLabel: "31 Dec" });
    expect(r.autoplaySeconds).toBe(5);
  });

  it("shows nothing when the slider is switched off", async () => {
    vi.mocked(db.siteSettings.findUnique).mockResolvedValue({ promoSliderEnabled: false, autoplaySeconds: 7 } as never);
    vi.mocked(db.promoSlide.findMany).mockResolvedValue([slide({})] as never);
    expect((await getHomepagePromos(SAT)).slides).toEqual([]);
  });

  it("never breaks the homepage, even before the database update", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(db.promoSlide.findMany).mockRejectedValue(new Error('relation "PromoSlide" does not exist'));
    expect(await getHomepagePromos(SAT)).toEqual({ slides: [], autoplaySeconds: 5, season: null });
  });
});
