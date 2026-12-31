import { describe, it, expect, vi } from "vitest";

vi.mock("next/cache", () => ({ unstable_cache: (fn: unknown) => fn }));

import { clip, parsePlace, ratingLabel, shortName } from "../../lib/google-reviews";

const review = (name: string, rating: number, text: string, when = "a month ago") => ({
  relativePublishTimeDescription: when,
  rating,
  text: { text, languageCode: "en" },
  authorAttribution: { displayName: name },
});

const fixture = {
  rating: 4.66,
  userRatingCount: 128,
  googleMapsUri: "https://maps.google.com/?cid=123",
  reviews: [
    review("Adaeze Obi", 5, "The jollof rice was smoky and the chicken was so tender. Delivery came early too!"),
    review("Tunde", 2, "Order came late and the rice was cold, very disappointing experience overall."),
    review("Ngozi Eze-Johnson", 4, "x".repeat(260)),
    review("Bola Ade", 5, "ok"),
    review("Chidi Okafor", 5, "Best stew in Lagos, I order every weekend without fail."),
    review("Fifth Person", 5, "A fifth great review that should not be shown at all here."),
  ],
};

describe("parsePlace", () => {
  it("keeps the real rating (one decimal) and count", () => {
    const d = parsePlace(fixture)!;
    expect(d.rating).toBe(4.7);
    expect(d.count).toBe(128);
    expect(ratingLabel(d.rating)).toBe("4.7");
    expect(d.mapsUrl).toBe("https://maps.google.com/?cid=123");
  });

  it("quotes at most 3 reviews, only 4+ stars with real text, with first name and initial", () => {
    const d = parsePlace(fixture)!;
    expect(d.reviews.map((r) => r.author)).toEqual(["Adaeze O.", "Ngozi E.", "Chidi O."]);
    expect(d.reviews.every((r) => r.rating >= 4)).toBe(true);
    expect(d.reviews[1].text.length).toBeLessThanOrEqual(201);
  });

  it("returns null without a usable rating, and drops non-https map links", () => {
    expect(parsePlace(null)).toBeNull();
    expect(parsePlace({})).toBeNull();
    expect(parsePlace({ rating: 4.5 })).toBeNull();
    expect(parsePlace({ rating: 9, userRatingCount: 3 })).toBeNull();
    expect(parsePlace({ rating: 4.5, userRatingCount: 3, googleMapsUri: "javascript:alert(1)" })!.mapsUrl).toBeNull();
    expect(parsePlace({ rating: 4.5, userRatingCount: 3 })!.reviews).toEqual([]);
  });
});

describe("shortName and clip", () => {
  it("handles odd names", () => {
    expect(shortName("  ada   obi ")).toBe("ada O.");
    expect(shortName("Madonna")).toBe("Madonna");
    expect(shortName("")).toBe("A customer");
    expect(shortName(undefined)).toBe("A customer");
  });

  it("clips at a word and adds an ellipsis, leaving short text alone", () => {
    expect(clip("short text")).toBe("short text");
    const out = clip("word ".repeat(80), 200);
    expect(out.endsWith("…")).toBe(true);
    expect(out.length).toBeLessThanOrEqual(201);
    expect(out).not.toMatch(/\s…$/);
  });
});
