import { describe, it, expect } from "vitest";
import { isStandalonePage, shouldShowComingSoon } from "../../lib/coming-soon";
import { businessFacts, dishJsonLd, dishSearchName } from "../../lib/seo";
import { reviewRequestMessage } from "../../lib/whatsapp";

const f = businessFacts({ NEXT_PUBLIC_APP_URL: "https://example.ng" } as unknown as NodeJS.ProcessEnv);

describe("dish pages", () => {
  it("stay live in coming-soon mode, but only for /menu/<slug>", () => {
    expect(shouldShowComingSoon("/menu/jollof-rice")).toBe(false);
    expect(isStandalonePage("/menu/jollof-rice/")).toBe(true);
    for (const p of ["/menu", "/menu/", "/menu/a/b", "/menu/Jollof Rice"]) expect(isStandalonePage(p), p).toBe(false);
  });

  it("use the name people search for", () => {
    expect(dishSearchName("Jollof Rice (scoop)")).toBe("Jollof Rice");
    expect(dishSearchName("Rice & Chicken Combo")).toBe("Rice & Chicken Combo");
  });

  it("describe the dish with an absolute URL, naira price and stock", () => {
    const d = dishJsonLd(
      { slug: "jollof-rice", title: "Jollof Rice (scoop)", description: "", basePrice: "600.00", imageUrl: "/menu/jollof-rice.jpg", isAvailable: false, category: { name: "Rice", slug: "rice" } },
      f
    );
    expect(d.url).toBe("https://example.ng/menu/jollof-rice");
    expect(d.image).toBe("https://example.ng/menu/jollof-rice.jpg");
    expect(d.offers).toMatchObject({ price: "600.00", priceCurrency: "NGN", availability: "https://schema.org/OutOfStock" });
  });
});

describe("review request", () => {
  it("includes the Google review link when there is one", () => {
    const m = reviewRequestMessage({ name: "Ada Obi", reviewUrl: "https://g.page/r/xyz/review" });
    expect(m).toMatch(/^Hi Ada!/);
    expect(m).toContain("https://g.page/r/xyz/review");
  });
  it("asks for feedback instead when there's no link yet", () => {
    expect(reviewRequestMessage({ name: "Ada", reviewUrl: "" })).not.toContain("Google review");
  });
});
