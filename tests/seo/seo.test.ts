import { describe, it, expect } from "vitest";
import { breadcrumbJsonLd, businessFacts, cateringFaqs, faqs, jsonLd, restaurantJsonLd, serviceAreaPhrase, serviceJsonLd, MADE_TO_ORDER, madeToOrderFaqs } from "../../lib/seo";
import { isStandalonePage, shouldShowComingSoon } from "../../lib/coming-soon";

const env = (extra: Record<string, string> = {}) => ({ NEXT_PUBLIC_APP_URL: "https://example.ng", ...extra }) as unknown as NodeJS.ProcessEnv;

describe("seo", () => {
  it("only lists real http(s) profile links and drops blanks", () => {
    const f = businessFacts(env({ NEXT_PUBLIC_INSTAGRAM_URL: "https://instagram.com/x", SEO_SAME_AS: " ,#,https://g.page/x" }));
    expect(f.sameAs).toEqual(["https://instagram.com/x", "https://g.page/x"]);
  });

  it("describes the service area from PREORDER_AREAS", () => {
    expect(serviceAreaPhrase(businessFacts(env()))).toBe("Lagos");
    expect(serviceAreaPhrase(businessFacts(env({ PREORDER_AREAS: "Ikeja,Yaba,Lekki" })))).toBe("Ikeja, Yaba and Lekki in Lagos");
  });

  it("builds a menu schema with naira prices grouped by category", () => {
    const ld = restaurantJsonLd(
      [
        { id: "1", title: "Jollof Rice", description: null, basePrice: "600.00", imageUrl: "/menu/jollof-rice.jpg", category: { name: "Rice", slug: "rice" } },
        { id: "2", title: "Turkey", description: null, basePrice: "5000.00", imageUrl: null, category: { name: "Protein", slug: "protein" } },
      ],
      businessFacts(env())
    );
    expect(ld.hasMenu.hasMenuSection.map((s) => s.name)).toEqual(["Rice", "Protein"]);
    expect(ld.hasMenu.hasMenuSection[0].hasMenuItem[0]).toMatchObject({ image: "https://example.ng/menu/jollof-rice.jpg", offers: { price: "600.00", priceCurrency: "NGN" } });
    expect(ld.priceRange).toBe("₦600 - ₦5,000");
  });

  it("escapes < so menu text can't break out of the script tag", () => {
    expect(jsonLd({ a: "</script><b>" })).not.toContain("</script>");
  });

  it("every FAQ answer is non-empty and the WhatsApp question only appears with a number", () => {
    expect(faqs(businessFacts(env())).every((f) => f.a.length > 20)).toBe(true);
    expect(faqs(businessFacts(env())).some((f) => f.q.includes("contact"))).toBe(!!process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || !!process.env.WHATSAPP_NUMBER);
  });

  it("serves the link-preview image during coming-soon mode", () => {
    expect(shouldShowComingSoon("/opengraph-image")).toBe(false);
  });

  it("keeps /soups and /catering live in coming-soon mode, but nothing that merely starts with those words", () => {
    for (const p of ["/soups", "/catering"]) {
      expect(shouldShowComingSoon(p), p).toBe(false);
      expect(isStandalonePage(p), p).toBe(true);
    }
    for (const p of ["/soupsx", "/catering-menu", "/checkout", "/events"]) expect(isStandalonePage(p), p).toBe(false);
  });

  it("anchors the catering price on the real menu, and leaves it out when unknown", () => {
    const f = businessFacts(env());
    expect(cateringFaqs(f, 3000)[0].a).toContain("₦3,000");
    expect(cateringFaqs(f)[0].a).not.toContain("₦");
  });

  it("lists every soup, stew and chicken dish we take requests for in the made-to-order FAQ", () => {
    const which = madeToOrderFaqs(businessFacts(env())).find((q) => q.q === "What can I order made to order?")!;
    for (const d of MADE_TO_ORDER) expect(which.a).toContain(d.name);
  });

  it("builds service and breadcrumb schema with absolute URLs", () => {
    const f = businessFacts(env());
    expect(serviceJsonLd({ path: "/soups", name: "Soups", serviceType: "x", description: "y" }, f).url).toBe("https://example.ng/soups");
    expect(breadcrumbJsonLd([{ name: "Home", path: "/" }, { name: "Soups", path: "/soups" }], f).itemListElement[1]).toMatchObject({ position: 2, item: "https://example.ng/soups" });
  });
});
