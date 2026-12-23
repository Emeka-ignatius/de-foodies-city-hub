/**
 * Where a customer came from: Google, Instagram, WhatsApp… Pure functions with no imports, used by the browser (to read
 * the landing link) and the server (to clean what the browser sent and to label the admin report).
 *
 * This is marketing information only. It comes from the browser, so it must never decide a price or a permission.
 */

export interface Visit {
  /** "google", "instagram", "whatsapp", another site's address, or "direct" */
  source: string;
  /** How: "search", "social", "gbp" (Google Business Profile), "bio", "email", "cpc"… */
  medium?: string;
  /** The campaign name from a tagged link, e.g. "december-jollof" */
  campaign?: string;
  /** The first page they opened, without anything after the ? */
  landing?: string;
}

/** Different spellings people put in links → one name, so the report doesn't split the same source. */
const ALIASES: Record<string, string> = {
  ig: "instagram", insta: "instagram", "instagram.com": "instagram",
  fb: "facebook", meta: "facebook", "facebook.com": "facebook",
  // Meta fills {{site_source_name}} in ad links with these
  msg: "messenger", an: "audience-network",
  wa: "whatsapp", "whatsapp.com": "whatsapp",
  tt: "tiktok", "tiktok.com": "tiktok",
  x: "twitter", "x.com": "twitter", "twitter.com": "twitter",
  "google.com": "google", "chatgpt.com": "chatgpt", "perplexity.ai": "perplexity", newsletter: "email",
};

/** Sites we recognise from the page the visitor came from. First match wins. */
const REFERRERS: [RegExp, string, string][] = [
  // Gemini lives on a google.com address, so it goes before Google search.
  [/^gemini\.google\.com$/, "gemini", "ai"],
  [/(^|\.)google\.[a-z.]+$|^com\.google\./, "google", "search"],
  [/(^|\.)bing\.com$/, "bing", "search"],
  [/(^|\.)duckduckgo\.com$/, "duckduckgo", "search"],
  [/(^|\.)yahoo\.com$/, "yahoo", "search"],
  [/(^|\.)instagram\.com$|^com\.instagram\./, "instagram", "social"],
  [/(^|\.)(facebook|fb)\.com$|^com\.facebook\./, "facebook", "social"],
  [/(^|\.)tiktok\.com$/, "tiktok", "social"],
  [/(^|\.)(whatsapp\.com|wa\.me)$|^com\.whatsapp/, "whatsapp", "social"],
  [/(^|\.)(twitter|x)\.com$|^t\.co$/, "twitter", "social"],
  [/(^|\.)youtube\.com$/, "youtube", "social"],
  [/(^|\.)(chatgpt|openai)\.com$/, "chatgpt", "ai"],
  [/(^|\.)perplexity\.ai$/, "perplexity", "ai"],
];

/** Coming back from paying, signing in or reading our email is not a new visit. */
const NOT_A_SOURCE = /(^|\.)(paystack\.com|paystack\.co)$|^accounts\.google\.com$|^(mail|outlook)\./;

/** Lowercase letters, numbers and a few safe marks only, so nothing odd ever reaches the admin report. */
export function cleanLabel(value: unknown, max = 60): string | undefined {
  if (typeof value !== "string") return undefined;
  const v = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^[-.]+|[-.]+$/g, "")
    .slice(0, max);
  return v || undefined;
}

export function cleanSource(value: unknown): string | undefined {
  const v = cleanLabel(value);
  return v ? (Object.hasOwn(ALIASES, v) ? ALIASES[v] : v) : undefined;
}

/**
 * Works out the source of one landing. Order of trust: our own tagged link (utm_source), ad click ids, the in-app
 * browser, then the page they came from. Returns null when there's nothing to go on (typed the address, or a WhatsApp
 * link without a tag), so an earlier known source isn't overwritten.
 */
export function classifyVisit(v: { search: string; referrer: string; userAgent: string; host: string; path?: string }): Visit | null {
  const q = new URLSearchParams(v.search);
  const landing = v.path ? v.path.slice(0, 120) : undefined;
  const campaign = cleanLabel(q.get("utm_campaign"));

  const tagged = cleanSource(q.get("utm_source"));
  if (tagged) return { source: tagged, medium: cleanLabel(q.get("utm_medium")), campaign, landing };
  if (q.has("gclid")) return { source: "google", medium: "cpc", campaign, landing };
  if (q.has("ttclid")) return { source: "tiktok", medium: "cpc", campaign, landing };

  if (/Instagram/i.test(v.userAgent)) return { source: "instagram", medium: "social", campaign, landing };
  if (/musical_ly|BytedanceWebview|TikTok/i.test(v.userAgent)) return { source: "tiktok", medium: "social", campaign, landing };
  if (/FBAN|FBAV/.test(v.userAgent)) return { source: "facebook", medium: "social", campaign, landing };

  let from = "";
  try {
    from = v.referrer ? new URL(v.referrer).hostname.toLowerCase() : "";
  } catch {
    from = "";
  }
  const own = v.host.toLowerCase().replace(/:\d+$/, "").replace(/^www\./, "");
  if (from && from.replace(/^www\./, "") !== own && !NOT_A_SOURCE.test(from)) {
    const known = REFERRERS.find(([re]) => re.test(from));
    if (known) return { source: known[1], medium: known[2], campaign, landing };
    const site = cleanLabel(from.replace(/^www\./, ""));
    if (site) return { source: site, medium: "referral", campaign, landing };
  }
  return q.has("fbclid") ? { source: "facebook", medium: "social", campaign, landing } : null;
}

/** What the server saves on the order. Anything missing or odd becomes "direct". */
export function orderAttribution(v: (Partial<Visit> & { visitId?: string }) | null | undefined) {
  const landing = typeof v?.landing === "string" && /^\/[A-Za-z0-9/_-]*$/.test(v.landing) ? v.landing.slice(0, 120) : null;
  return {
    trafficSource: cleanSource(v?.source) ?? "direct",
    trafficMedium: cleanLabel(v?.medium) ?? null,
    trafficCampaign: cleanLabel(v?.campaign) ?? null,
    landingPage: landing,
    visitId: typeof v?.visitId === "string" && /^[A-Za-z0-9-]{12,40}$/.test(v.visitId) ? v.visitId : null,
  };
}

const LABELS: Record<string, string> = {
  google: "Google", instagram: "Instagram", facebook: "Facebook", tiktok: "TikTok", whatsapp: "WhatsApp", twitter: "X (Twitter)",
  youtube: "YouTube", bing: "Bing", duckduckgo: "DuckDuckGo", yahoo: "Yahoo", chatgpt: "ChatGPT", perplexity: "Perplexity",
  messenger: "Messenger", "audience-network": "Meta Audience Network",
  gemini: "Gemini", email: "Email", flyer: "Flyer", referral: "Friend's referral link", direct: "Direct / unknown",
};

export const sourceLabel = (source: string | null | undefined) => (!source ? "Before tracking started" : Object.hasOwn(LABELS, source) ? LABELS[source] : source);

/** A link with the tags that make its orders show up under the right source. */
export function taggedLink(site: string, opts: { path?: string; source: string; medium?: string; campaign?: string; code?: string }): string {
  const url = new URL(opts.path && opts.path.startsWith("/") ? opts.path : "/", site);
  url.searchParams.set("utm_source", opts.source);
  if (opts.medium) url.searchParams.set("utm_medium", opts.medium);
  const campaign = cleanLabel(opts.campaign);
  if (campaign) url.searchParams.set("utm_campaign", campaign);
  if (opts.code) url.searchParams.set("code", opts.code);
  return url.toString();
}
