import { unstable_cache } from "next/cache";

/**
 * Our Google rating and a few recent reviews, from the Places API (New). Server-only: the key never reaches the browser.
 * Everything fails silent: no key, a Google outage or a slow reply just means the homepage shows without the block.
 */

export interface GoogleReview {
  /** "Ada O.": first name and initial only */
  author: string;
  rating: number;
  /** Clipped for the card */
  text: string;
  /** "2 months ago", as Google words it */
  when: string | null;
}

export interface GoogleReviewsData {
  /** The real Google rating, e.g. 4.7 */
  rating: number;
  count: number;
  reviews: GoogleReview[];
  /** Our page on Google Maps */
  mapsUrl: string | null;
}

const TEXT_LIMIT = 200;
const SHOWN = 3;
/** Reviews below this are never picked as the quotes; the overall rating still shows the real number. */
const QUOTE_MIN_RATING = 4;

/** "Ada Obi" → "Ada O."; "Ada" stays "Ada". */
export function shortName(full: unknown): string {
  const parts = typeof full === "string" ? full.trim().split(/\s+/).filter(Boolean) : [];
  if (parts.length === 0) return "A customer";
  if (parts.length === 1) return parts[0];
  return `${parts[0]} ${Array.from(parts[parts.length - 1])[0].toUpperCase()}.`;
}

/** Cuts at a word boundary near the limit and adds "…". */
export function clip(text: string, limit = TEXT_LIMIT): string {
  const t = text.replace(/\s+/g, " ").trim();
  if (t.length <= limit) return t;
  const cut = t.slice(0, limit);
  const space = cut.lastIndexOf(" ");
  return `${(space > limit * 0.6 ? cut.slice(0, space) : cut).replace(/[\s.,;:!-]+$/, "")}…`;
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;
const httpUrl = (v: unknown) => (typeof v === "string" && /^https:\/\//.test(v) ? v : null);

/** Turns the Places response into what the page needs. Null when there is no usable rating. */
export function parsePlace(json: unknown): GoogleReviewsData | null {
  if (!isObj(json)) return null;
  const rating = json.rating;
  const count = json.userRatingCount;
  if (typeof rating !== "number" || !(rating > 0 && rating <= 5) || typeof count !== "number" || !(count > 0)) return null;

  const raw = Array.isArray(json.reviews) ? json.reviews : [];
  const reviews: GoogleReview[] = [];
  for (const r of raw) {
    if (!isObj(r) || typeof r.rating !== "number" || r.rating < QUOTE_MIN_RATING) continue;
    const body = isObj(r.text) ? r.text.text : isObj(r.originalText) ? r.originalText.text : null;
    if (typeof body !== "string" || body.trim().length < 15) continue;
    reviews.push({
      author: shortName(isObj(r.authorAttribution) ? r.authorAttribution.displayName : null),
      rating: r.rating,
      text: clip(body),
      when: typeof r.relativePublishTimeDescription === "string" ? r.relativePublishTimeDescription : null,
    });
    if (reviews.length === SHOWN) break;
  }
  return { rating: Math.round(rating * 10) / 10, count: Math.floor(count), reviews, mapsUrl: httpUrl(json.googleMapsUri) };
}

/** "4.7", always one decimal. */
export const ratingLabel = (rating: number) => rating.toFixed(1);

export const GOOGLE_REVIEWS_REVALIDATE_SECONDS = 12 * 60 * 60;
const TIMEOUT_MS = 3000;
/** After a failure, don't ask Google again for this long (per server instance), so an outage can't slow every page. */
const RETRY_AFTER_MS = 5 * 60 * 1000;
let retryAt = 0;

async function fetchPlace(key: string, placeId: string): Promise<GoogleReviewsData> {
  const res = await fetch(`https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}`, {
    headers: { "X-Goog-Api-Key": key, "X-Goog-FieldMask": "rating,userRatingCount,reviews,googleMapsUri" },
    cache: "no-store",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`Places API answered ${res.status}`);
  const data = parsePlace(await res.json());
  if (!data) throw new Error("Places API reply had no rating");
  return data;
}

/**
 * Cached for 12 hours by Next's data cache. The cached function THROWS on failure, because a thrown call is not stored:
 * a bad moment at Google is retried, not remembered for half a day.
 */
const cached = unstable_cache(fetchPlace, ["google-reviews-v1"], { revalidate: GOOGLE_REVIEWS_REVALIDATE_SECONDS, tags: ["google-reviews"] });

/** Null when it isn't set up or anything goes wrong. Never throws. */
export async function getGoogleReviews(): Promise<GoogleReviewsData | null> {
  const key = process.env.GOOGLE_PLACES_API_KEY;
  const placeId = process.env.GOOGLE_PLACE_ID;
  if (!key || !placeId || Date.now() < retryAt) return null;
  try {
    return await cached(key, placeId);
  } catch (err) {
    retryAt = Date.now() + RETRY_AFTER_MS;
    console.error("[google-reviews] couldn't load:", err instanceof Error ? err.message : err);
    return null;
  }
}
