import { beforeEach, describe, expect, it, vi } from "vitest";
import { FootprintBatchSchema, isBot, parseUserAgent } from "../../lib/footprints-events";
import { issueText, pageName, stepText } from "../../lib/footprints-report";

vi.mock("../../lib/db", () => ({
  db: {
    siteVisit: { upsert: vi.fn(), deleteMany: vi.fn() },
    siteVisitEvent: { createMany: vi.fn() },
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
    vi.clearAllMocks();
    resetRateLimits();
  });

  it("creates the visit with device, place and source, then saves its steps", async () => {
    const res = await post(
      { s: "visit-1234567890ab", v: "visitor-1234567890", c: { returning: true, source: "tiktok", landing: "/", screen: "390x844" }, e: [{ t: "page_view", p: "/" }, { t: "dish_view", m: "dish1", l: "Jollof Cember", n: 3000 }] },
      IPHONE_TIKTOK,
      { "x-vercel-ip-city": "Ikeja", "x-vercel-ip-country-region": "LA", "x-vercel-ip-country": "NG" },
    );
    expect(res.status).toBe(204);
    const arg = vi.mocked(db.siteVisit.upsert).mock.calls[0][0];
    expect(arg.create).toMatchObject({ id: "visit-1234567890ab", device: "mobile", os: "iOS", browser: "TikTok app", city: "Ikeja", region: "LA", source: "tiktok", isReturning: true, pageViews: 1, screen: "390x844" });
    expect(arg.update).toMatchObject({ pageViews: { increment: 1 } });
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
    expect(db.siteVisit.upsert).not.toHaveBeenCalled();
  });

  it("keeps working when the database is unavailable", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(db.siteVisit.upsert).mockRejectedValueOnce(new Error("down"));
    expect((await post({ s: "visit-1234567890ab", v: "visitor-1234567890", e: [{ t: "page_view", p: "/" }] })).status).toBe(204);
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
