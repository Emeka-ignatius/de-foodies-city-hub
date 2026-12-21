import { afterEach, describe, expect, it, vi } from "vitest";
import { csvCell, toCsv } from "../../lib/csv";
import { lagosRange, metaAdsReport, parseInsights } from "../../lib/meta-ads";
import { matchCampaigns } from "../../lib/ads-match";
import { cleanSource, sourceLabel } from "../../lib/attribution";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("CSV export", () => {
  it("quotes commas and quotes, and keeps link text from running as a formula", () => {
    expect(csvCell('Ikeja, "GRA"')).toBe('"Ikeja, ""GRA"""');
    expect(csvCell("=HYPERLINK(\"x\")")).toBe("\"'=HYPERLINK(\"\"x\"\")\"");
    expect(csvCell("+234")).toBe("'+234");
    expect(csvCell(4500)).toBe("4500");
    expect(csvCell(null)).toBe("");
  });

  it("starts with a BOM so Excel shows ₦ correctly", () => {
    expect(toCsv([["a", 1], ["b", 2]])).toBe("\uFEFFa,1\r\nb,2\r\n");
  });
});

describe("Meta ads report", () => {
  it("reads spend and pixel events per campaign, biggest spend first", () => {
    const { currency, campaigns } = parseInsights([
      { campaign_name: "Small test", spend: "1000", account_currency: "NGN" },
      {
        campaign_name: "December Jollof",
        spend: "25000.50",
        impressions: "40000",
        reach: "18000",
        inline_link_clicks: "900",
        actions: [
          { action_type: "offsite_conversion.fb_pixel_add_to_cart", value: "60" },
          { action_type: "offsite_conversion.fb_pixel_initiate_checkout", value: "30" },
          { action_type: "offsite_conversion.fb_pixel_purchase", value: "12" },
          { action_type: "purchase", value: "99" },
        ],
        action_values: [{ action_type: "offsite_conversion.fb_pixel_purchase", value: "84000" }],
        account_currency: "NGN",
      },
    ]);
    expect(currency).toBe("NGN");
    expect(campaigns[0]).toMatchObject({
      name: "December Jollof",
      key: "december-jollof",
      spend: 25000.5,
      clicks: 900,
      addToCart: 60,
      checkouts: 30,
      purchases: 12,
      purchaseValue: 84000,
    });
    expect(campaigns[1]).toMatchObject({ name: "Small test", purchases: 0, clicks: 0 });
  });

  it("puts our own orders next to the campaign whose name the link carried, from any Meta placement", () => {
    const [jollof, other] = matchCampaigns(
      parseInsights([
        { campaign_name: "December Jollof", spend: "20000" },
        { campaign_name: "Soups", spend: "5000" },
      ]).campaigns,
      [
        { name: "december-jollof", source: "Facebook", orders: 3, sales: 30000 },
        { name: "december-jollof", source: "Instagram", orders: 2, sales: 15000 },
        { name: "december-jollof", source: "TikTok", orders: 9, sales: 90000 },
      ],
    );
    expect(jollof).toMatchObject({ ourOrders: 5, ourSales: 45000 });
    expect(other).toMatchObject({ ourOrders: 0, ourSales: 0 });
  });

  it("understands Meta's placement names in ad links", () => {
    expect(sourceLabel(cleanSource("fb"))).toBe("Facebook");
    expect(sourceLabel(cleanSource("ig"))).toBe("Instagram");
    expect(sourceLabel(cleanSource("msg"))).toBe("Messenger");
    expect(sourceLabel(cleanSource("an"))).toBe("Meta Audience Network");
  });

  it("asks Meta for the same Lagos days the page counts", () => {
    // 21 Dec 2026, 00:30 in Lagos (23:30 UTC the day before)
    expect(lagosRange(7, new Date("2026-12-20T23:30:00Z"))).toEqual({ since: "2026-12-15", until: "2026-12-21" });
  });

  it("stays off without a token, and sends the token in a header, never the URL", async () => {
    expect(await metaAdsReport(30)).toEqual({ status: "off" });

    vi.stubEnv("META_ADS_ACCESS_TOKEN", "secret-token");
    vi.stubEnv("META_AD_ACCOUNT_ID", "act_120253884519010530");
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ data: [{ campaign_name: "A", spend: "10" }] })));
    vi.stubGlobal("fetch", fetchMock);
    const report = await metaAdsReport(30);
    expect(report).toMatchObject({ status: "ok", campaigns: [{ name: "A", spend: 10 }] });
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toContain("/act_120253884519010530/insights");
    expect(String(url)).not.toContain("secret-token");
    expect(init.headers.Authorization).toBe("Bearer secret-token");
  });

  it("shows Meta's reason when it refuses", async () => {
    vi.stubEnv("META_ADS_ACCESS_TOKEN", "expired");
    vi.stubEnv("META_AD_ACCOUNT_ID", "1");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: { message: "Session has expired" } }), { status: 400 })));
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await metaAdsReport(7)).toEqual({ status: "error", message: "Session has expired" });
  });
});
