/**
 * One place for what a crawler, an answer engine and a social card all need to
 * describe this site, so the tagline, the keywords, the questions and the
 * structured data can never drift apart from each other.
 */

/** Everything the outside world is told about the project. */
export const SITE = {
  name: "Audit the Rank",
  tagline: "The finality of coin ranks",
  description:
    "Four market caps per coin, the rank each one implies, and the contradictions inside the CoinMarketCap record, measured on a live top 500 response.",
  summary:
    "Audit the Rank reads a live CoinMarketCap top 500 response and shows, for every coin, four market caps side by side: the reported cap, the cap its circulating supply implies, the cap its fully diluted supply implies, and the cap its self reported supply implies. Each cap implies a different rank. Where they disagree, the record is contradicting itself, and the tool measures by how much.",
  keywords: [
    "coin rank audit",
    "coinmarketcap rank",
    "market cap consistency",
    "crypto rank contradictions",
    "circulating supply audit",
    "self reported market cap",
    "fully diluted valuation",
    "cmc top 500",
    "crypto data quality",
    "market cap comparison",
    "token rank check",
  ],
  applicationCategory: "FinanceApplication",
  author: {
    name: "MD Ayaan Siddiqui",
    url: "https://moayaan.com",
    sameAs: [
      "https://github.com/moayaan1911",
      "https://www.linkedin.com/in/ayaaneth",
      "https://x.com/moayaan1911",
    ],
  },
} as const;

/**
 * The origin the site is served from. A custom domain cannot be guessed from the
 * platform variables, which always describe the vercel.app host, so SITE_URL wins
 * when it is set. Otherwise the production domain, then the deployment domain,
 * then the local port, so a preview build never claims to be production.
 * @returns An absolute origin with no trailing slash.
 */
export function siteUrl(): string {
  const configured = process.env.SITE_URL;
  if (configured !== undefined && configured !== "") {
    return configured.startsWith("http") ? configured.replace(/\/$/, "") : `https://${configured.replace(/\/$/, "")}`;
  }

  const production = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  if (production !== undefined && production !== "") return `https://${production}`;

  const deployment = process.env.VERCEL_URL;
  if (deployment !== undefined && deployment !== "") return `https://${deployment}`;

  return "http://localhost:3000";
}
