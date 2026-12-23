import { describe, it, expect } from "vitest";
import { classifyVisit, orderAttribution, sourceLabel, taggedLink } from "../../lib/attribution";
import { CreateOrderSchema } from "../../lib/schemas/orders";

const visit = (o: { search?: string; referrer?: string; userAgent?: string }) =>
  classifyVisit({ search: o.search ?? "", referrer: o.referrer ?? "", userAgent: o.userAgent ?? "Mozilla/5.0 Chrome", host: "www.defoodies.test", path: "/soups" });

describe("where a visitor came from", () => {
  it("a tagged link wins over everything, and spellings are merged", () => {
    expect(visit({ search: "?utm_source=IG&utm_medium=bio&utm_campaign=December Jollof!", referrer: "https://www.google.com/" })).toEqual({
      source: "instagram", medium: "bio", campaign: "december-jollof", landing: "/soups",
    });
  });

  it.each([
    ["https://www.google.com/", "google"],
    ["https://www.google.com.ng/", "google"],
    ["android-app://com.google.android.googlequicksearchbox/", "google"],
    ["https://gemini.google.com/", "gemini"],
    ["https://l.instagram.com/?u=x", "instagram"],
    ["https://www.tiktok.com/", "tiktok"],
    ["https://web.whatsapp.com/", "whatsapp"],
    ["https://chatgpt.com/", "chatgpt"],
    ["https://lagosfoodblog.com/best-jollof", "lagosfoodblog.com"],
  ])("%s is %s", (referrer, source) => expect(visit({ referrer })?.source).toBe(source));

  it("recognises the Instagram and TikTok in-app browsers, which hide the page they came from", () => {
    expect(visit({ userAgent: "Mozilla/5.0 (iPhone) Instagram 300.0" })?.source).toBe("instagram");
    expect(visit({ userAgent: "Mozilla/5.0 musical_ly_2022 BytedanceWebview" })?.source).toBe("tiktok");
  });

  it("paying, signing in, our own pages and typed addresses are not a source", () => {
    for (const referrer of ["https://checkout.paystack.com/x", "https://accounts.google.com/", "https://defoodies.test/menu", "", "not a url"]) {
      expect(visit({ referrer })).toBeNull();
    }
  });
});

describe("what is saved on the order", () => {
  it("no visit means direct", () => {
    expect(orderAttribution(undefined)).toEqual({ trafficSource: "direct", trafficMedium: null, trafficCampaign: null, landingPage: null, visitId: null });
  });

  it("strips anything that isn't a plain label, and refuses odd landing pages", () => {
    const a = orderAttribution({ source: "<script>alert(1)</script>", campaign: "x".repeat(400), landing: "/orders?t=secret" });
    expect(a.trafficSource).toMatch(/^[a-z0-9._-]+$/);
    expect(a.trafficCampaign).toHaveLength(60);
    expect(a.landingPage).toBeNull();
    expect(sourceLabel(orderAttribution({ source: "constructor" }).trafficSource)).toBe("constructor");
  });

  it("a broken visit never stops an order", () => {
    const base = { branchId: "b", fulfillmentType: "PICKUP", items: [{ menuItemId: "i", quantity: 1, selectedModifiers: [] }] };
    expect(CreateOrderSchema.parse({ ...base, visit: { source: 42 } }).visit).toBeUndefined();
    expect(CreateOrderSchema.parse({ ...base, visit: "nonsense" }).visit).toBeUndefined();
    expect(CreateOrderSchema.parse(base).visit).toBeUndefined();
  });
});

it("links made in the admin are read back as the same source", () => {
  const link = taggedLink("https://defoodies.test", { path: "/soups", source: "whatsapp", medium: "message", campaign: "Soup Week", code: "SOUP10" });
  expect(link).toBe("https://defoodies.test/soups?utm_source=whatsapp&utm_medium=message&utm_campaign=soup-week&code=SOUP10");
  expect(visit({ search: new URL(link).search })).toMatchObject({ source: "whatsapp", campaign: "soup-week" });
  expect(taggedLink("https://defoodies.test", { path: "https://evil.test", source: "x" })).toMatch(/^https:\/\/defoodies\.test\//);
});
