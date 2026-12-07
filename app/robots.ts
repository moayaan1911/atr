import type { MetadataRoute } from "next";

import { siteUrl } from "@/lib/seo";

/**
 * Crawlers that answer questions directly, rather than only indexing pages.
 * They are named one by one because a single wildcard rule is not a signal that
 * a site wants to be read, and an accidentally blocked engine loses the citation
 * with no warning at all.
 */
const ANSWER_ENGINES = [
  "GPTBot",
  "OAI-SearchBot",
  "ChatGPT-User",
  "ClaudeBot",
  "Claude-User",
  "anthropic-ai",
  "Google-Extended",
  "PerplexityBot",
  "Perplexity-User",
  "Applebot",
  "Applebot-Extended",
  "CCBot",
  "Bytespider",
  "Amazonbot",
  "DuckAssistBot",
  "meta-externalagent",
  "YouBot",
  "AI2Bot",
  "cohere-ai",
];

/**
 * The API is closed to crawlers on purpose. Every call there spends a metered
 * upstream credit, so an indexing bot walking it would empty the allowance the
 * page itself runs on. Humans and their own scripts still get it: this file
 * only speaks to bots that choose to obey it.
 * @returns The robots rules for this site.
 */
export default function robots(): MetadataRoute.Robots {
  const origin = siteUrl();

  return {
    rules: [
      ...ANSWER_ENGINES.map((userAgent) => ({
        userAgent,
        allow: "/",
        disallow: ["/api/"],
      })),
      { userAgent: "*", allow: "/", disallow: ["/api/"] },
    ],
    sitemap: `${origin}/sitemap.xml`,
    host: origin,
  };
}
