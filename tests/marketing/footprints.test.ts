import { beforeEach, describe, expect, it, vi } from "vitest";
import { FootprintBatchSchema, isBot, parseUserAgent } from "../../lib/footprints-events";
import { issueText, pageName, stepText } from "../../lib/footprints-report";

vi.mock("../../lib/db", () => ({
  db: {
    siteVisit: { findUnique: vi.fn(), create: vi.fn(), update: vi.fn(), deleteMany: vi.fn() },
    siteVisitEvent: { createMany: vi.fn(), count: vi.fn() },
  },
}));

import { db } from "../../lib/db";
import { POST } from "../../app/api/fp/route";
import { resetRateLimits } from "../../lib/rate-limit";

const IPHONE_TIKTOK =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 musical_ly_35.1.0 JsSdk/2.0 NetType/WIFI";
const ANDROID_CHROME = "Mozilla/5.0 (Linux; Android 14; SM-A146B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
const ANDROID_INSTAGRAM = `${ANDROID_CHROME} Instagram 360.0.0.30.109 Android`;
const MAC_SAFARI = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15";
const IPAD = "Mozilla/5.0 (iPad; CPU OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";

describe("reading the device", () => {
  it("spots TikTok and Instagram's own browsers", () => {
    expect(parseUserAgent(IPHONE_TIKTOK)).toEqual({ device: "mobile", os: "iOS", browser: "TikTok app" });
    expect(parseUserAgent(ANDROID_INSTAGRAM)).toEqual({ device: "mobile", os: "Android", browser: "Instagram app" });
  });
  it("tells phones, tablets and computers apart", () => {
    expect(parseUserAgent(ANDROID_CHROME)).toEqual({ device: "mobile", os: "Android", browser: "Chrome" });
    expect(parseUserAgent(MAC_SAFARI)).toEqual({ device: "desktop", os: "macOS", browser: "Safari" });
    expect(parseUserAgent(IPAD).device).toBe("tablet");
  });
  it("leaves out search engines and link previews", () => {
    expect(isBot("Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)")).toBe(true);
    expect(isBot("facebookexternalhit/1.1")).toBe(true);
    expect(isBot("")).toBe(true);
    expect(isBot(ANDROID_CHROME)).toBe(false);
  });
});

describe("what the browser may send", () => {
  const batch = (e: unknown[]) => ({ s: "visit-1234567890ab", v: "visitor-1234567890", e });
  it("drops anything after ? in a page address (guest links carry private tokens there)", () => {
    const r = FootprintBatchSchema.parse(batch([{ t: "page_view", p: "/orders?o=DF-1&t=secret" }]));
    expect(r.e[0].p).toBe("/orders");
  });
  it("refuses unknown step types and odd ids", () => {
    expect(FootprintBatchSchema.safeParse(batch([{ t: "drop_table" }])).success).toBe(false);
    expect(FootprintBatchSchema.safeParse({ ...batch([{ t: "page_view", p: "/" }]), s: "<script>" }).success).toBe(false);
  });
  it("strips markup from labels", () => {
    const r = FootprintBatchSchema.parse(batch([{ t: "contact_click", l: "<b>whatsapp</b>" }]));
    expect(r.e[0].l).toBe("bwhatsapp/b");
  });
});

describe("saving footprints", () => {
  const post = (body: unknown, ua = ANDROID_CHROME, extra: Record<string, string> = {}) =>
    POST(new Request("https://x.test/api/fp", { method: "POST", body: JSON.stringify(body), headers: { "user-agent": ua, "x-real-ip": "1.2.3.4", ...extra } }) as never);

  beforeEach(() => {
    vi.resetAllMocks();
    resetRateLimits();
    vi.mocked(db.siteVisit.findUnique).mockResolvedValue(null as never);
    vi.mocked(db.siteVisitEvent.count).mockResolvedValue(0 as never);
  });

  it("creates the visit with device, place and source, then saves its steps", async () => {
    const res = await post(
      { s: "visit-1234567890ab", v: "visitor-1234567890", c: { returning: true, source: "tiktok", landing: "/", screen: "390x844" }, e: [{ t: "page_view", p: "/" }, { t: "dish_view", m: "dish1", l: "Jollof Cember", n: 3000 }] },
      IPHONE_TIKTOK,
      { "x-vercel-ip-city": "Ikeja", "x-vercel-ip-country-region": "LA", "x-vercel-ip-country": "NG" },
    );
    expect(res.status).toBe(204);
    const arg = vi.mocked(db.siteVisit.create).mock.calls[0][0];
    expect(arg.data).toMatchObject({ id: "visit-1234567890ab", device: "mobile", os: "iOS", browser: "TikTok app", city: "Ikeja", region: "LA", source: "tiktok", isReturning: true, pageViews: 1, screen: "390x844" });
    expect(vi.mocked(db.siteVisitEvent.createMany).mock.calls[0][0]).toEqual({
      data: [
        { visitId: "visit-1234567890ab", type: "page_view", path: "/", menuItemId: null, label: null, value: null },
        { visitId: "visit-1234567890ab", type: "dish_view", path: null, menuItemId: "dish1", label: "Jollof Cember", value: 3000 },
      ],
    });
  });

  it("ignores bots and junk without ever showing an error", async () => {
    expect((await post({ s: "visit-1234567890ab", v: "visitor-1234567890", e: [{ t: "page_view", p: "/" }] }, "Googlebot/2.1")).status).toBe(204);
    expect((await post({ nonsense: true })).status).toBe(204);
    expect(db.siteVisit.create).not.toHaveBeenCalled();
  });

  it("keeps working when the database is unavailable", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(db.siteVisit.create).mockRejectedValueOnce(new Error("down"));
    expect((await post({ s: "visit-1234567890ab", v: "visitor-1234567890", e: [{ t: "page_view", p: "/" }] })).status).toBe(204);
  });

  const body = (n = 1) => ({ s: "visit-1234567890ab", v: "visitor-1234567890", e: Array.from({ length: n }, () => ({ t: "page_view", p: "/menu" })) });

  it("adds to an existing visit only for the visitor who started it", async () => {
    vi.mocked(db.siteVisit.findUnique).mockResolvedValue({ visitorId: "someone-else-1234" } as never);
    expect((await post(body())).status).toBe(204);
    expect(db.siteVisit.update).not.toHaveBeenCalled();
    expect(db.siteVisitEvent.createMany).not.toHaveBeenCalled();

    vi.mocked(db.siteVisit.findUnique).mockResolvedValue({ visitorId: "visitor-1234567890" } as never);
    await post(body(2));
    expect(db.siteVisit.update).toHaveBeenCalledOnce();
    expect(vi.mocked(db.siteVisit.update).mock.calls[0][0].data).toMatchObject({ pageViews: { increment: 2 } });
    expect(db.siteVisitEvent.createMany).toHaveBeenCalledOnce();
  });

  it("caps the steps stored for one visit at 500", async () => {
    vi.mocked(db.siteVisit.findUnique).mockResolvedValue({ visitorId: "visitor-1234567890" } as never);
    vi.mocked(db.siteVisitEvent.count).mockResolvedValue(499 as never);
    await post(body(3));
    expect(vi.mocked(db.siteVisitEvent.createMany).mock.calls[0][0]?.data).toHaveLength(1);

    vi.mocked(db.siteVisitEvent.createMany).mockClear();
    vi.mocked(db.siteVisitEvent.count).mockResolvedValue(500 as never);
    expect((await post(body(3))).status).toBe(204);
    expect(db.siteVisitEvent.createMany).not.toHaveBeenCalled();
  });

  it("drops a post from another site", async () => {
    const res = await post(body(), ANDROID_CHROME, { origin: "https://evil.example", host: "x.test" });
    expect(res.status).toBe(204);
    expect(db.siteVisit.create).not.toHaveBeenCalled();
    await post(body(), ANDROID_CHROME, { origin: "https://x.test", host: "x.test" });
    expect(db.siteVisit.create).toHaveBeenCalledOnce();
  });

  it("limits how many new visits one address can start in an hour", async () => {
    for (let i = 0; i < 35; i++) await post({ ...body(), s: `visit-${String(i).padStart(12, "0")}` });
    expect(db.siteVisit.create).toHaveBeenCalledTimes(30);
  });
});

describe("footprints in words", () => {
  const dishes = new Map([["d1", "Jollof Cember"]]);
  const slugs = new Map([["jollof-cember", "Jollof Cember"]]);
  it("names pages and steps plainly", () => {
    expect(pageName("/", slugs)).toBe("Home");
    expect(pageName("/menu/jollof-cember", slugs)).toBe("Jollof Cember");
    expect(stepText({ type: "add_to_cart", path: null, menuItemId: "d1", label: null, value: 3000 }, dishes, slugs)).toBe("Added Jollof Cember (₦3,000)");
    expect(stepText({ type: "payment_cancel", path: null, menuItemId: null, label: null, value: null }, dishes, slugs)).toBe("Closed payment without paying");
  });
  it("explains checkout problems", () => {
    expect(issueText("ADDRESS_NOT_LOCATED")).toBe("Address not found on the map");
    expect(issueText("missing: address, phone")).toBe("Left out: address, phone");
  });
});
