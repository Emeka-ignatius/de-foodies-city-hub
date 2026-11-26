/**
 * Settings for the pre-order funnel. Everything here is read from environment variables so the owner can change
 * delivery areas, the opening note or the founding offer without a code change. Nothing is invented: when a
 * setting is missing, the matching part of the page simply doesn't show.
 */

export interface PreorderConfig {
  /** Delivery areas for the dropdown. Empty = the customer types their area instead. */
  areas: string[];
  /** Short opening line shown on the page, e.g. "mid-January". Empty = no promise is made. */
  openingNote: string;
  /** How many founding spots exist. 0 = no founding-customer counter is shown. */
  foundingSpots: number;
  /** The founding-customer perk in plain words, e.g. "Free delivery on your first order". Empty = none shown. */
  foundingPerk: string;
}

function parseSpots(v: string | undefined): number {
  const n = Number.parseInt((v ?? "").trim(), 10);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

export function getPreorderConfig(env: NodeJS.ProcessEnv = process.env): PreorderConfig {
  return {
    areas: (env.PREORDER_AREAS ?? "")
      .split(",")
      .map((a) => a.trim())
      .filter(Boolean),
    openingNote: (env.OPENING_NOTE ?? "").trim(),
    foundingSpots: parseSpots(env.FOUNDING_SPOTS),
    foundingPerk: (env.FOUNDING_PERK ?? "").trim(),
  };
}
