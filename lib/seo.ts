/**
 * One source of truth for how the business describes itself to search engines and AI assistants.
 * Metadata, JSON-LD, /llms.txt and the FAQ all read from here, so they never contradict each other.
 *
 * Nothing is invented: optional facts (social profiles, street address, areas) come from environment variables and
 * are left out when not set. Search engines and AI answer engines penalise inconsistent business facts (NAP:
 * name, address, phone), so fill these in once and keep them identical to the Google Business Profile.
 */
import type { BentoMenuItem } from "@/components/bento/BentoCard";
import { appUrl } from "./mail";
import { businessWhatsApp } from "./whatsapp";
import { getPreorderConfig } from "./preorder-config";
import { PREP_RANGE } from "./prep-time";
import { MADE_TO_ORDER } from "../constants/lead-content";

export { SOUPS, MADE_TO_ORDER, DISH_GROUPS, MADE_TO_ORDER_STEPS, EVENT_TYPES } from "../constants/lead-content";

export const BRAND = {
  name: "De-Foodies City Hub",
  shortName: "De-Foodies",
  tagline: "Authentic Nigerian Food, Delivered Fresh",
  cuisine: "Nigerian",
  currency: "NGN",
  themeColor: "#590202",
  logoPath: "/assets/de-foodies-logo-trimmed.png",
} as const;

export interface BusinessFacts {
  url: string;
  city: string;
  region: string;
  country: string;
  streetAddress: string;
  phone: string; // E.164, e.g. +2347044640086. Empty when not set.
  whatsappUrl: string;
  /** Public contact email for customers and data requests (CONTACT_EMAIL, else MAIL_REPLY_TO). Empty when not set. */
  email: string;
  areas: string[];
  sameAs: string[]; // social profiles, Google Business Profile, directory listings
}

function contactEmail(env: NodeJS.ProcessEnv): string {
  const raw = (env.NEXT_PUBLIC_CONTACT_EMAIL ?? env.CONTACT_EMAIL ?? env.MAIL_REPLY_TO ?? "").trim();
  const m = raw.match(/<([^>]+)>/); // accepts "Name <a@b.com>" too
  const e = (m ? m[1] : raw).trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) ? e : "";
}

/** Business facts read from the environment. Safe to call on the server only. */
export function businessFacts(env: NodeJS.ProcessEnv = process.env): BusinessFacts {
  const wa = businessWhatsApp();
  const sameAs = [
    env.NEXT_PUBLIC_INSTAGRAM_URL,
    env.NEXT_PUBLIC_TIKTOK_URL,
    env.NEXT_PUBLIC_FACEBOOK_URL,
    env.NEXT_PUBLIC_X_URL,
    env.NEXT_PUBLIC_YOUTUBE_URL,
    env.GOOGLE_BUSINESS_PROFILE_URL,
    ...(env.SEO_SAME_AS ?? "").split(","),
  ]
    .map((s) => (s ?? "").trim())
    .filter((s) => /^https?:\/\//.test(s));

  return {
    url: env === process.env ? appUrl() : (env.NEXT_PUBLIC_APP_URL || appUrl()).replace(/\/$/, ""),
    city: (env.BUSINESS_CITY ?? "Lagos").trim(),
    region: (env.BUSINESS_REGION ?? "Lagos State").trim(),
    country: "NG",
    streetAddress: (env.BRANCH_ADDRESS ?? "").trim(),
    phone: wa ? `+${wa}` : "",
    whatsappUrl: wa ? `https://wa.me/${wa}` : "",
    email: contactEmail(env),
    areas: getPreorderConfig(env).areas,
    sameAs: [...new Set(sameAs)],
  };
}

/** "Lagos" or "Ikeja, Yaba and Lekki in Lagos" — used in copy so area pages and answers stay accurate. */
export function serviceAreaPhrase(f: BusinessFacts): string {
  if (f.areas.length === 0) return f.city;
  if (f.areas.length === 1) return `${f.areas[0]}, ${f.city}`;
  return `${f.areas.slice(0, -1).join(", ")} and ${f.areas.at(-1)} in ${f.city}`;
}

/** Robots meta for pages that must never appear in search (staff portals, checkout, account pages). */
export const NO_INDEX = { index: false, follow: false, nocache: true } as const;

// ───────────────────────────── FAQ (powers /faq, FAQPage schema and /llms.txt) ─────────────────────────────

export interface Faq {
  q: string;
  a: string;
}

/**
 * Written the way people ask Google, ChatGPT and voice assistants. Each answer starts with the direct answer in the
 * first sentence (that is what answer engines quote), then adds detail. Only facts the product actually supports.
 */
export function faqs(f: BusinessFacts = businessFacts()): Faq[] {
  const where = serviceAreaPhrase(f);
  const list: Faq[] = [
    {
      q: "What is De-Foodies City Hub?",
      a: `De-Foodies City Hub is an online Nigerian food delivery kitchen in ${f.city}. You order home-style Nigerian dishes such as jollof rice, fried rice, coconut rice, stir-fry spaghetti, chicken, turkey and plantain on our website, pay online, and track your order live until it reaches you.`,
    },
    {
      q: `Do you deliver Nigerian food in ${f.city}?`,
      a: `Yes. We deliver across ${where}. Enter your address at checkout to confirm we cover your area.`,
    },
    {
      q: "What food is on the De-Foodies menu?",
      a: "Rice dishes (jollof rice, fried rice, coconut rice and white rice by the scoop), stir-fry spaghetti, proteins (chicken drumstick, chicken thigh, turkey, beef, eggs, sausage), extras (plantain, salad, stew) and combos such as Rice & Chicken and the Turkey Rice Feast. Prices are shown in naira on the menu.",
    },
    {
      q: `Where can I buy stir-fry spaghetti in ${f.city}?`,
      a: `From De-Foodies City Hub. We cook stir-fry spaghetti fresh after you order, on its own, with chicken or turkey, or as the Spaghetti Combo with protein, egg and plantain, and deliver it across ${where}. Prices are shown in naira on the menu.`,
    },
    {
      q: "Can I order Nigerian soups like egusi or ogbono, or stew and chicken?",
      a: "Yes, made to order. Request Egusi, Ogbono, Afang, Oha or Vegetable soup, Tomato or Ofada stew, stew and chicken, or another dish on our made-to-order page. We send you a costed market list on WhatsApp, you pay for it, and we buy the ingredients fresh and cook it at your home or at our kitchen and deliver it.",
    },
    {
      q: "How do I pay?",
      a: "You pay online at checkout through Paystack, Nigeria's secure payment gateway. Card payments are supported, and other Paystack options such as bank transfer may be available depending on your bank.",
    },
    {
      q: "How long does delivery take?",
      a: `Your food is cooked after you order, so it is ready in about ${PREP_RANGE.replace(" mins", "")} minutes. Delivery time is added on top and depends on how far you are from the kitchen. You can follow the order live on the tracking page.`,
    },
    {
      q: "Can I order for later?",
      a: "Yes. If the kitchen is closed or resting, you can still pay at checkout and we cook your order when it reopens, and checkout tells you when that is. For soups, stews and chicken that need shopping and long cooking, use our made-to-order page (/soups) and tell us the day you need it.",
    },
    {
      q: "Can I track my food order?",
      a: "Yes. After payment your order moves live through Confirmed, Preparing, Ready, Out for delivery and Delivered, and the tracking page updates by itself without refreshing.",
    },
    {
      q: "Do you do catering for events?",
      a: "Yes. We cater weddings, birthdays, office lunches, corporate events, and wakes and memorials in Lagos. Send a catering request on our catering page with the date, number of guests and your area, and we follow up on WhatsApp with a menu and quote.",
    },
    {
      q: "Do you offer weekly meal plans?",
      a: "Weekly and monthly Nigerian meal-prep plans are coming soon. You will be able to choose your meals and delivery days, and pause, skip or cancel any time.",
    },
    {
      q: "What happens if my order is cancelled?",
      a: "If we cancel a paid order, you are refunded in full to the account you paid with through Paystack.",
    },
  ];
  if (f.whatsappUrl) {
    list.push({
      q: "How do I contact De-Foodies?",
      a: `Message us on WhatsApp at ${f.phone}. It is the fastest way to reach us about an order, a soup request or catering.`,
    });
  }
  return list;
}

// ───────────────────────────── /soups (made to order) and /catering content ─────────────────────────────

/** The made-to-order page (still at /soups, so existing links and search listings keep working): soups, stews and chicken. */
export function madeToOrderFaqs(f: BusinessFacts = businessFacts()): Faq[] {
  return [
    {
      q: `How much does it cost to order egusi or ogbono soup, or stew and chicken, in ${f.city}?`,
      a: "It depends on the dish, how much you want and the market price of the ingredients that week. You never pay a guessed price: we send you a costed market list (ingredients plus our service charge) and you only pay once you've seen and agreed to it. Transport or delivery is added where it applies.",
    },
    {
      q: "Can you come and cook it in my house?",
      a: `Yes. Choose "Come and cook at my home" when you send your request and we cook in your kitchen in ${serviceAreaPhrase(f)}. Or choose "Cook at yours and deliver" and we cook at our kitchen and bring it to you.`,
    },
    {
      q: "Can I choose the meat, fish or how it is cooked?",
      a: "Yes. Tell us in your request (for example assorted meat, goat meat, dry fish, ponmo, less pepper, more crayfish, fried or grilled chicken). It goes on your market list, so the price you see already includes it.",
    },
    {
      q: "What can I order made to order?",
      a: `${MADE_TO_ORDER.map((d) => d.name).join(", ")}, and other Nigerian soups, stews and chicken dishes on request. If you don't see yours, choose "Something else" and tell us which one.`,
    },
    {
      q: "Do I pay before I know the price?",
      a: "No. Sending a request is free. You only pay after we've sent you the costed market list and you've confirmed it.",
    },
  ];
}

export function cateringFaqs(f: BusinessFacts = businessFacts(), fromPrice?: number): Faq[] {
  return [
    {
      q: `How much does event catering cost in ${f.city}?`,
      a: `It depends on the number of guests and the menu you choose. ${fromPrice ? `As a guide, our everyday plates start from ₦${fromPrice.toLocaleString("en-NG")}. ` : ""}Send a catering request with your date, guest count and area, and we send you a full quote on WhatsApp before you commit to anything.`,
    },
    {
      q: "What food can you cater?",
      a: "Nigerian party favourites from our kitchen: jollof rice, fried rice, coconut rice and white rice, chicken, turkey and beef, plantain, salad, spaghetti, stew, and soups and stews such as egusi, ogbono, afang, oha and tomato stew cooked to order.",
    },
    {
      q: "What kind of events do you cater?",
      a: "Weddings, birthdays, office lunches, corporate events, wakes and memorials, and family gatherings. Tell us what you're planning, big or small.",
    },
    {
      q: "Do you deliver to the event venue?",
      a: `Yes, within ${serviceAreaPhrase(f)}. The transport cost is included in your quote, so there are no surprises on the day.`,
    },
    {
      q: "How far in advance should I book catering?",
      a: "As early as you can, especially for weddings and big events. Send your request with the date and we'll confirm on WhatsApp whether we can take it.",
    },
  ];
}

// ───────────────────────────── JSON-LD builders ─────────────────────────────

/** A service page (soups, catering) attached to the restaurant entity. */
export function serviceJsonLd(o: { path: string; name: string; serviceType: string; description: string; offers?: string[] }, f: BusinessFacts = businessFacts()) {
  return {
    "@context": "https://schema.org",
    "@type": "Service",
    "@id": `${f.url}${o.path}#service`,
    name: o.name,
    serviceType: o.serviceType,
    description: o.description,
    url: `${f.url}${o.path}`,
    provider: { "@type": "Restaurant", "@id": `${f.url}/#restaurant`, name: BRAND.name, url: f.url },
    areaServed: (f.areas.length ? f.areas.map((a) => `${a}, ${f.city}`) : [f.city]).map((name) => ({ "@type": "Place", name })),
    ...(o.offers?.length
      ? { hasOfferCatalog: { "@type": "OfferCatalog", name: o.name, itemListElement: o.offers.map((name) => ({ "@type": "Offer", itemOffered: { "@type": "Service", name } })) } }
      : {}),
  };
}

export function breadcrumbJsonLd(trail: { name: string; path: string }[], f: BusinessFacts = businessFacts()) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: trail.map((t, i) => ({ "@type": "ListItem", position: i + 1, name: t.name, item: `${f.url}${t.path}` })),
  };
}

const abs = (url: string, path: string) => (/^https?:\/\//.test(path) ? path : `${url}${path.startsWith("/") ? "" : "/"}${path}`);

/** Organization + WebSite. Goes on every page through the root layout. */
export function siteJsonLd(f: BusinessFacts = businessFacts()) {
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": `${f.url}/#organization`,
        name: BRAND.name,
        alternateName: [BRAND.shortName, "De Foodies", "DeFoodies"],
        url: f.url,
        logo: abs(f.url, BRAND.logoPath),
        slogan: BRAND.tagline,
        ...(f.sameAs.length ? { sameAs: f.sameAs } : {}),
        ...(f.phone
          ? { contactPoint: { "@type": "ContactPoint", telephone: f.phone, contactType: "customer service", areaServed: f.country, availableLanguage: ["en"] } }
          : {}),
      },
      {
        "@type": "WebSite",
        "@id": `${f.url}/#website`,
        url: f.url,
        name: BRAND.name,
        inLanguage: "en-NG",
        publisher: { "@id": `${f.url}/#organization` },
      },
    ],
  };
}

/**
 * Restaurant (a delivery kitchen is still a Restaurant/FoodEstablishment to Google) with the live menu and prices.
 * This is what lets Google, Bing, ChatGPT and Perplexity answer "where can I order jollof rice in Lagos" with us.
 */
export function restaurantJsonLd(items: Pick<BentoMenuItem, "id" | "title" | "description" | "basePrice" | "imageUrl" | "category">[], f: BusinessFacts = businessFacts()) {
  const sections = new Map<string, typeof items>();
  for (const it of items) {
    const key = it.category?.name ?? "Menu";
    sections.set(key, [...(sections.get(key) ?? []), it]);
  }

  const prices = items.map((i) => Number(i.basePrice)).filter((n) => Number.isFinite(n) && n > 0);

  return {
    "@context": "https://schema.org",
    "@type": "Restaurant",
    "@id": `${f.url}/#restaurant`,
    name: BRAND.name,
    url: f.url,
    image: abs(f.url, BRAND.logoPath),
    logo: abs(f.url, BRAND.logoPath),
    description: `Online Nigerian food delivery in ${f.city}: jollof rice, fried rice, coconut rice, stir-fry spaghetti, chicken, turkey, plantain and made-to-order soups, stews and chicken. Order online, pay with Paystack and track your delivery live.`,
    servesCuisine: ["Nigerian", "West African", "African"],
    priceRange: prices.length ? `₦${Math.min(...prices).toLocaleString("en-NG")} - ₦${Math.max(...prices).toLocaleString("en-NG")}` : "₦₦",
    currenciesAccepted: BRAND.currency,
    paymentAccepted: "Credit Card, Debit Card",
    acceptsReservations: false,
    parentOrganization: { "@id": `${f.url}/#organization` },
    ...(f.phone ? { telephone: f.phone } : {}),
    ...(f.sameAs.length ? { sameAs: f.sameAs } : {}),
    address: {
      "@type": "PostalAddress",
      ...(f.streetAddress && !/^lagos,?\s*nigeria$/i.test(f.streetAddress) ? { streetAddress: f.streetAddress } : {}),
      addressLocality: f.city,
      addressRegion: f.region,
      addressCountry: f.country,
    },
    areaServed: (f.areas.length ? f.areas.map((a) => `${a}, ${f.city}`) : [f.city]).map((name) => ({ "@type": "Place", name })),
    potentialAction: {
      "@type": "OrderAction",
      target: { "@type": "EntryPoint", urlTemplate: `${f.url}/`, actionPlatform: ["http://schema.org/DesktopWebPlatform", "http://schema.org/MobileWebPlatform"] },
    },
    hasMenu: {
      "@type": "Menu",
      name: `${BRAND.name} Menu`,
      inLanguage: "en-NG",
      hasMenuSection: [...sections.entries()].map(([name, list]) => ({
        "@type": "MenuSection",
        name,
        hasMenuItem: list.map((it) => ({
          "@type": "MenuItem",
          name: it.title,
          ...("slug" in it && it.slug ? { url: `${f.url}/menu/${it.slug}` } : {}),
          ...(it.description ? { description: it.description } : {}),
          ...(it.imageUrl ? { image: abs(f.url, it.imageUrl) } : {}),
          offers: { "@type": "Offer", price: Number(it.basePrice).toFixed(2), priceCurrency: BRAND.currency, availability: "https://schema.org/InStock" },
        })),
      })),
    },
  };
}

/** "Jollof Rice (scoop)" → "Jollof Rice": the name people search for. */
export const dishSearchName = (title: string) => title.replace(/\s*\(.*?\)\s*/g, " ").replace(/\s+/g, " ").trim();

/** One dish's own page: the dish as a menu item with its price, attached to the restaurant. */
export function dishJsonLd(
  it: Pick<BentoMenuItem, "title" | "description" | "basePrice" | "imageUrl" | "isAvailable" | "category"> & { slug: string; options?: string[] },
  f: BusinessFacts = businessFacts()
) {
  const url = `${f.url}/menu/${it.slug}`;
  return {
    "@context": "https://schema.org",
    "@type": "MenuItem",
    "@id": `${url}#dish`,
    name: it.title,
    url,
    ...(it.description ? { description: it.description } : {}),
    ...(it.imageUrl ? { image: abs(f.url, it.imageUrl) } : {}),
    menuAddOn: it.options?.length ? it.options.map((name) => ({ "@type": "MenuItem", name })) : undefined,
    offers: {
      "@type": "Offer",
      price: Number(it.basePrice).toFixed(2),
      priceCurrency: BRAND.currency,
      availability: it.isAvailable ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
      url,
      seller: { "@type": "Restaurant", "@id": `${f.url}/#restaurant`, name: BRAND.name },
      areaServed: { "@type": "City", name: f.city },
    },
  };
}

export function faqJsonLd(list: Faq[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: list.map(({ q, a }) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })),
  };
}

/** Serialises JSON-LD for a <script> tag, escaping "<" so menu text can never close the tag early. */
export function jsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
