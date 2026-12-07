import type { MetadataRoute } from "next";

import { siteUrl } from "@/lib/seo";

/**
 * One page, so one entry. It is listed anyway because a sitemap is the cheapest
 * way to state the canonical origin, and answer engines read it before they
 * decide a site is worth quoting. The timestamp is the cache time, which is the
 * honest answer for a page whose content is a live scan.
 * @returns Every indexable route on the site.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  "use cache";

  return [
    {
      url: siteUrl(),
      lastModified: new Date(),
      changeFrequency: "daily",
      priority: 1,
    },
    {
      url: `${siteUrl()}/how-it-works`,
      lastModified: new Date(),
      changeFrequency: "monthly",
      priority: 0.7,
    },
    {
      url: `${siteUrl()}/faq`,
      lastModified: new Date(),
      changeFrequency: "monthly",
      priority: 0.6,
    },
  ];
}
