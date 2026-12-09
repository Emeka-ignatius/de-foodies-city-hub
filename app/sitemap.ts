import type { MetadataRoute } from "next";
import { appUrl } from "@/lib/mail";
import { isComingSoonOn } from "@/lib/coming-soon";
import { getPublicMenuCatalog, slugOf } from "@/lib/menu-service";

/**
 * Only public, indexable pages. While the site is in coming-soon mode every other URL shows the same pre-order
 * page, so only the home page and the standalone pages (/soups, /catering, /menu/<dish>) are listed.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const url = appUrl();
  const now = new Date();

  const landing: MetadataRoute.Sitemap = [
    { url: `${url}/soups`, lastModified: now, changeFrequency: "weekly", priority: 0.8 },
    { url: `${url}/catering`, lastModified: now, changeFrequency: "weekly", priority: 0.8 },
    // One page per dish ("jollof rice delivery lagos" lands on the jollof page, not the whole menu)
    ...(await getPublicMenuCatalog()).items.map((i) => ({
      url: `${url}/menu/${slugOf(i)}`,
      lastModified: now,
      changeFrequency: "weekly" as const,
      priority: 0.7,
    })),
  ];

  if (isComingSoonOn()) {
    return [{ url: `${url}/`, lastModified: now, changeFrequency: "daily", priority: 1 }, ...landing];
  }

  return [
    { url: `${url}/`, lastModified: now, changeFrequency: "daily", priority: 1 },
    ...landing,
    { url: `${url}/faq`, lastModified: now, changeFrequency: "monthly", priority: 0.7 },
    { url: `${url}/subscriptions`, lastModified: now, changeFrequency: "weekly", priority: 0.6 },
  ];
}
