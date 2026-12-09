import type { MetadataRoute } from "next";
import { appUrl } from "@/lib/mail";

/** Private areas: staff portals, account pages, checkout and APIs. Nothing here should ever rank. */
const PRIVATE = ["/admin", "/kitchen", "/delivery", "/api/", "/checkout", "/orders", "/subscriptions/manage", "/login", "/sign-up", "/forgot-password", "/reset-password"];

/**
 * AI answer engines (ChatGPT search, Perplexity, Claude, Gemini, Copilot, Apple Intelligence) are named explicitly
 * and allowed. Being quotable by them is the whole point of GEO/AEO, so we opt in rather than rely on "*".
 */
const AI_CRAWLERS = [
  "GPTBot",
  "OAI-SearchBot",
  "ChatGPT-User",
  "PerplexityBot",
  "Perplexity-User",
  "ClaudeBot",
  "Claude-SearchBot",
  "Claude-User",
  "Google-Extended",
  "Applebot-Extended",
  "Bingbot",
  "Meta-ExternalAgent",
];

export default function robots(): MetadataRoute.Robots {
  const url = appUrl();
  return {
    rules: [
      { userAgent: "*", allow: "/", disallow: PRIVATE },
      { userAgent: AI_CRAWLERS, allow: ["/", "/llms.txt"], disallow: PRIVATE },
    ],
    sitemap: `${url}/sitemap.xml`,
    host: url,
  };
}
