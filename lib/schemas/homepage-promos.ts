import { z } from "zod";

const day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a valid date")
  .refine((d) => !Number.isNaN(Date.parse(d)), "Choose a valid date")
  .nullable();

/** Optional short text: blank becomes null. */
const text = (max: number, what: string) =>
  z
    .string()
    .trim()
    .max(max, `Keep ${what} under ${max} characters`)
    .transform((v) => v || null)
    .nullable();

/** Only our own uploads (Vercel Blob) or the site's own files, so next/image can always show them. */
export const imageUrl = z
  .string()
  .trim()
  .refine((v) => {
    if (!v) return true;
    if (v.startsWith("/") && !v.startsWith("//")) return true;
    try {
      const u = new URL(v);
      return u.protocol === "https:" && u.hostname.endsWith(".public.blob.vercel-storage.com");
    } catch {
      return false;
    }
  }, "Upload the photo here instead of pasting a link")
  .transform((v) => v || null)
  .nullable();

/** A page on this site ("/catering") or a full https:// link. Nothing else, so a slide can't run a script. */
export function isSafeLink(v: string) {
  if (v.startsWith("/") && !v.startsWith("//")) return true;
  try {
    return new URL(v).protocol === "https:";
  } catch {
    return false;
  }
}

export const SlideInputSchema = z
  .object({
    tag: text(32, "the tag"),
    headline: z.string().trim().min(1, "Add a headline").max(60, "Keep the headline under 60 characters"),
    highlight: text(24, "the gold text"),
    body: text(140, "the short text"),
    promoCodeId: z.string().trim().min(1).nullable(),
    ctaLabel: text(24, "the button text"),
    ctaType: z.enum(["DISH", "CATEGORY", "URL"]),
    ctaTarget: text(300, "the link"),
    priceLabel: text(20, "the price"),
    showEndDate: z.boolean(),
    imageUrl,
    theme: z.enum(["MAROON", "BLUSH", "GOLD"]),
    startsOn: day,
    endsOn: day,
    weekdays: z.array(z.number().int().min(0).max(6)).max(7),
  })
  .refine((s) => !s.startsOn || !s.endsOn || s.startsOn <= s.endsOn, { message: "The end date is before the start date" })
  .refine((s) => !s.ctaLabel || !!s.ctaTarget, { message: "Choose where the button goes" })
  .refine((s) => s.ctaType !== "URL" || !s.ctaTarget || isSafeLink(s.ctaTarget), {
    message: "A link must be a page on this site (starting with /) or start with https://",
  });
export type SlideInput = z.input<typeof SlideInputSchema>;
export type SlideData = z.output<typeof SlideInputSchema>;

export const SeasonInputSchema = z
  .object({
    name: z.string().trim().min(1, "Name the season, e.g. Christmas 2026").max(60, "Keep the name under 60 characters"),
    title: z.string().trim().min(1, "Add the section title").max(60, "Keep the title under 60 characters"),
    chipLabel: z.string().trim().min(1, "Add the chip text, e.g. Christmas").max(20, "Keep the chip text under 20 characters"),
    badgeLabel: z.string().trim().min(1, "Add the dish badge, e.g. CHRISTMAS").max(20, "Keep the badge under 20 characters"),
    bentoTag: text(32, "the card tag"),
    bentoTitle: text(60, "the card title"),
    bentoText: text(140, "the card text"),
    bentoCtaLabel: text(24, "the card button"),
    bentoImageUrl: imageUrl,
    startsOn: day,
    endsOn: day,
    autoHideAtEnd: z.boolean(),
    dishes: z
      .array(z.object({ menuItemId: z.string().min(1), badgeLabel: text(20, "the dish badge") }))
      .max(24, "A season can have 24 dishes at most"),
  })
  .refine((s) => !s.startsOn || !s.endsOn || s.startsOn <= s.endsOn, { message: "The end date is before the start date" })
  .refine((s) => new Set(s.dishes.map((d) => d.menuItemId)).size === s.dishes.length, { message: "A dish is in the list twice" });
export type SeasonInput = z.input<typeof SeasonInputSchema>;
export type SeasonData = z.output<typeof SeasonInputSchema>;

export const SiteSettingsSchema = z.object({
  promoSliderEnabled: z.boolean(),
  autoplaySeconds: z.number({ message: "Enter the seconds as a number" }).int("Use whole seconds").min(2, "At least 2 seconds").max(15, "15 seconds at most"),
});
export type SiteSettingsInput = z.infer<typeof SiteSettingsSchema>;
