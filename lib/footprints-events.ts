import { z } from "zod";

/**
 * Footprints: what a visitor did on the site, step by step. Shared by the browser (lib/footprints.ts), the endpoint
 * that saves them (app/api/fp) and the admin report. Pure: no database, no browser APIs.
 */

export const EVENT_TYPES = [
  "page_view",
  "dish_view",
  "add_to_cart",
  "checkout_start",
  /** Paystack opened */
  "payment_open",
  /** Paystack closed without paying */
  "payment_cancel",
  /** Paid, but we couldn't confirm it straight away */
  "payment_unconfirmed",
  "purchase",
  /** The order couldn't start: label = why (address, sold out, code…) */
  "checkout_issue",
  "slide_click",
  "code_copy",
  /** WhatsApp, phone or social link: label = which */
  "contact_click",
] as const;
export type EventType = (typeof EVENT_TYPES)[number];

/** Random ids the browser makes: letters, numbers and dashes only. */
const id = z.string().regex(/^[A-Za-z0-9-]{12,40}$/);
const shortText = (max: number) =>
  z
    .string()
    .max(500)
    .transform((v) => v.replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, max) || undefined)
    .optional();

/** A page path without anything after ? or # (those can carry private tokens). */
const path = z
  .string()
  .max(300)
  .transform((v) => {
    const p = v.split(/[?#]/)[0];
    return /^\/[A-Za-z0-9/_\-.]*$/.test(p) ? p.slice(0, 120) : undefined;
  })
  .optional();

export const FootprintEventSchema = z.object({
  t: z.enum(EVENT_TYPES),
  p: path,
  /** Dish id */
  m: shortText(40),
  /** Label */
  l: shortText(80),
  /** Naira */
  n: z.number().int().min(0).max(10_000_000).optional(),
});

export const FootprintBatchSchema = z.object({
  /** Visit id */
  s: id,
  /** Visitor id */
  v: id,
  /** Sent with every batch; used only when the visit is new */
  c: z
    .object({
      screen: shortText(12),
      returning: z.boolean().optional(),
      signedIn: z.boolean().optional(),
      source: shortText(60),
      medium: shortText(60),
      campaign: shortText(60),
      landing: path,
    })
    .optional(),
  e: z.array(FootprintEventSchema).min(1).max(40),
});
export type FootprintBatch = z.infer<typeof FootprintBatchSchema>;
export type FootprintEvent = z.input<typeof FootprintEventSchema>;

export interface DeviceInfo {
  device: "mobile" | "tablet" | "desktop";
  os: string;
  browser: string;
}

/** Device, system and browser from the user-agent text. In-app browsers come first: TikTok and Instagram matter here. */
export function parseUserAgent(ua: string): DeviceInfo {
  // Android tablets leave "Mobile" out of the whole string (checked as a whole: in-app browsers repeat "Android" at the end).
  const tablet = /iPad|Tablet|PlayBook|Silk/i.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua));
  const mobile = !tablet && /Mobi|iPhone|iPod|Android|Opera Mini|IEMobile/i.test(ua);
  const os = /iPhone|iPad|iPod/i.test(ua)
    ? "iOS"
    : /Android/i.test(ua)
      ? "Android"
      : /Windows/i.test(ua)
        ? "Windows"
        : /Mac OS X|Macintosh/i.test(ua)
          ? "macOS"
          : /CrOS/i.test(ua)
            ? "ChromeOS"
            : /Linux/i.test(ua)
              ? "Linux"
              : "Other";
  const browser = /musical_ly|BytedanceWebview|TikTok|trill/i.test(ua)
    ? "TikTok app"
    : /Instagram/i.test(ua)
      ? "Instagram app"
      : /FBAN|FBAV|FB_IAB/i.test(ua)
        ? "Facebook app"
        : /Snapchat/i.test(ua)
          ? "Snapchat app"
          : /WhatsApp/i.test(ua)
            ? "WhatsApp"
            : /OPR\/|Opera Mini|OPiOS/i.test(ua)
              ? "Opera"
              : /Edg\//i.test(ua)
                ? "Edge"
                : /SamsungBrowser/i.test(ua)
                  ? "Samsung Internet"
                  : /CriOS|Chrome\//i.test(ua)
                    ? "Chrome"
                    : /FxiOS|Firefox\//i.test(ua)
                      ? "Firefox"
                      : /Safari\//i.test(ua)
                        ? "Safari"
                        : "Other";
  return { device: tablet ? "tablet" : mobile ? "mobile" : "desktop", os, browser };
}

/** Search engines, link previews and test tools: not people, so not counted. */
export const isBot = (ua: string) =>
  !ua || /bot|crawl|spider|slurp|headless|lighthouse|pagespeed|preview|facebookexternalhit|embedly|python|curl|wget|axios|node-fetch|vercel-screenshot/i.test(ua);
