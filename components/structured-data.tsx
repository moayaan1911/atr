import { FAQ } from "@/lib/faq";
import { SITE, siteUrl } from "@/lib/seo";

/**
 * The graph a crawler or an answer engine reads instead of guessing from markup.
 * Every field here is a fact the page itself states, and the questions are the
 * same array the visible answers are rendered from, so the markup can never
 * promise an answer the page does not show.
 * @returns The schema.org graph for this site.
 */
function buildGraph() {
  const origin = siteUrl();

  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        "@id": `${origin}/#website`,
        url: origin,
        name: SITE.name,
        description: SITE.description,
        inLanguage: "en",
        publisher: { "@id": `${origin}/#author` },
      },
      {
        "@type": "WebApplication",
        "@id": `${origin}/#app`,
        name: SITE.name,
        alternateName: SITE.tagline,
        url: origin,
        description: SITE.description,
        applicationCategory: SITE.applicationCategory,
        operatingSystem: "Any modern browser",
        browserRequirements: "Requires JavaScript",
        isAccessibleForFree: true,
        inLanguage: "en",
        offers: {
          "@type": "Offer",
          price: "0",
          priceCurrency: "USD",
        },
        featureList: [
          "four market caps per coin",
          "the rank each cap implies",
          "rank contradictions across the record",
          "fully diluted and self reported supply compared",
          "cost curve by market cap band",
        ],
        author: { "@id": `${origin}/#author` },
        isBasedOn: "https://coinmarketcap.com/api/documentation/v1/",
      },
      {
        "@type": "Person",
        "@id": `${origin}/#author`,
        name: SITE.author.name,
        url: SITE.author.url,
        sameAs: [...SITE.author.sameAs],
      },
      {
        "@type": "FAQPage",
        "@id": `${origin}/#questions`,
        isPartOf: { "@id": `${origin}/#website` },
        mainEntity: FAQ.map((item) => ({
          "@type": "Question",
          name: item.question,
          acceptedAnswer: { "@type": "Answer", text: item.answer },
        })),
      },
    ],
  };
}

/**
 * Emits the structured data as one script tag. The closing angle brackets are
 * escaped so a string in the graph can never terminate the tag early.
 * @returns A script element carrying JSON-LD.
 */
export default function StructuredData() {
  const json = JSON.stringify(buildGraph()).replace(/</g, "\\u003c");

  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: json }} />;
}
