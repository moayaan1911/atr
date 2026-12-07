import type { Metadata } from "next";
import Link from "next/link";

import JsonLd from "@/components/json-ld";
import { CMC_LISTINGS } from "@/lib/links";
import { SITE, siteUrl } from "@/lib/seo";

export const metadata: Metadata = {
  title: "How it works",
  description:
    "Every layer behind the audit: one capture from the listings endpoint, four market caps and the rank each implies, the contradiction checks, the rank cost curve, the anomaly tests and the sensitivity bands.",
  alternates: { canonical: "/how-it-works" },
  openGraph: {
    title: `How it works | ${SITE.name}`,
    description:
      "From one API response to four caps, four ranks and one contradiction count, layer by layer.",
    url: "/how-it-works",
  },
};

/** One stage of the pipeline, with the numbers that belong to it. */
type Stage = {
  index: string;
  title: string;
  body: string;
  detail?: string;
};

const STAGES: readonly Stage[] = [
  {
    index: "01",
    title: "One request, one capture",
    body: "A single call to the listings endpoint returns the top 500 coins, which costs two credits at one credit per 250 rows. Everything on this site comes out of that one response: no second endpoint, no joined dataset, no stored history. The capture timestamp travels with the report so a reader always knows how old the numbers are.",
    detail: "No database. No cron. No model. One request, scored in the browser request that asked for it.",
  },
  {
    index: "02",
    title: "Four caps, because there are four supplies",
    body: "CoinMarketCap defines four market caps for the same coin, and the only difference between them is which supply gets multiplied by the price. The circulating cap is the one the ranking uses. Minted market cap uses the total supply net of burns. Fully diluted valuation uses the maximum supply. The fourth is the figure the project reports for itself, which the methodology displays beside the verified one without letting it move the rank.",
  },
  {
    index: "03",
    title: "The rank each cap implies",
    body: "Every coin is re-ranked inside the scanned set under each of the four caps, and the places it moves between them are recorded. Ties break on value, then on the published rank, then on the coin id, so the ordering is stable and a rerun of the same capture produces the same table to the row. In the capture committed to the repository, 382 rows carry a published rank that disagrees with the order of their own caps, and 56 disagree by a factor of two or more.",
  },
  {
    index: "04",
    title: "Contradictions are data errors, not signals",
    body: "Three checks run on every row: a reported supply above the declared maximum supply, a reported supply above the total supply, and a supply listed by CoinMarketCap that itself exceeds the coin's maximum. A breach smaller than one hundredth of a percent is treated as rounding and separated from a real violation, so the tool does not cry wolf over float arithmetic. The same capture carries 42 breaches, of which 20 survive the rounding check.",
  },
  {
    index: "05",
    title: "What one place costs",
    body: "The cost curve asks how many dollars of market cap separate consecutive ranks, measured from the scan at each depth band. Beside it sits the analytic version, taken from the market's own rank-size power law, which in the committed capture is log cap equals 27.382 minus 1.698 times log position, with an R squared of 0.9964. One is what the market looks like; the other is what a smooth market would predict. The distance between them is the interesting part.",
  },
  {
    index: "06",
    title: "Two anomaly tests, both computed from the scan",
    body: "The first is a modified Z score on the log ratio between the reported supply and the supply the API lists, using the median and the median absolute deviation with the 0.6745 constant, flagged past 3.5. The second is each coin's residual against the rank-size power law, which catches a cap that does not fit the shape of everything around it. Neither is an accusation: both are flags that say this row is unusual enough to read rather than trust.",
  },
  {
    index: "07",
    title: "Sensitivity, instead of a confidence interval",
    body: "Reported supplies are perturbed by one, five and ten percent in both directions and every rank is rebuilt, so each headline figure can state how much of itself survives a modest change to a single field. A bootstrap interval over one point estimate would have been a fabricated distribution, and a fabricated distribution is not evidence.",
    detail: "The bands are printed beside the figures they qualify, not buried in a footnote.",
  },
  {
    index: "08",
    title: "What it refuses to do",
    body: "It does not value anything: no price is called fair, cheap or expensive. It does not forecast. It does not rank projects by merit, only a project's own numbers against each other. A null is shown as no report on record rather than filled in, because inventing a gap where a project simply stays quiet would be a false accusation wearing the costume of data.",
  },
];

/** The endpoint, shown as the source line rather than described in prose. */
const ENDPOINT = CMC_LISTINGS.replace("https://", "");

/**
 * The method page. It describes the engine as it is built, with the figures from
 * the capture committed to the repository rather than from a live scan, so the
 * numbers stay true as the market moves.
 * @returns The how it works page.
 */
export default function HowItWorksPage() {
  const origin = siteUrl();

  const graph = {
    "@context": "https://schema.org",
    "@type": "TechArticle",
    "@id": `${origin}/how-it-works#article`,
    headline: `How ${SITE.name} works`,
    description:
      "The layers behind the audit: one capture, four caps, four implied ranks, contradiction checks, the cost curve, anomaly tests and sensitivity bands.",
    url: `${origin}/how-it-works`,
    isPartOf: { "@id": `${origin}/#website` },
    author: { "@id": `${origin}/#author` },
    inLanguage: "en",
    about: ["Market capitalization", "Rank correlation", "Data quality", "CoinMarketCap"],
  };

  return (
    <main className="mx-auto w-full max-w-[900px] px-5 pb-28 pt-14 sm:px-8">
      <p className="label">Method</p>

      <h1 className="mt-4 font-hero text-[clamp(1.9rem,5.4vw,3rem)] font-bold leading-[1.02] tracking-[-0.03em] text-ink">
        One response, eight layers
      </h1>

      <p className="mt-5 max-w-[66ch] text-[15px] leading-relaxed text-ink-2">
        Every figure on this site is produced by plain deterministic code over a single captured
        response. This page is the whole pipeline, in the order the code runs it.
      </p>

      <p className="num mt-6 text-[12px] text-ink-3">GET {ENDPOINT}</p>

      <ol className="mt-14 space-y-12">
        {STAGES.map((stage) => (
          <li key={stage.index} className="grid gap-x-8 gap-y-3 sm:grid-cols-[56px_minmax(0,1fr)]">
            <p className="num text-[12px] text-ink-3 sm:pt-1">{stage.index}</p>

            <div>
              <h2 className="h-sec text-[17px] text-ink">{stage.title}</h2>
              <p className="mt-3 max-w-[70ch] text-[14.5px] leading-relaxed text-ink-2">{stage.body}</p>
              {stage.detail === undefined ? null : (
                <p className="mt-3 max-w-[70ch] text-[13px] leading-relaxed text-ink-3">{stage.detail}</p>
              )}
            </div>
          </li>
        ))}
      </ol>

      <p className="mt-16 border-t border-line pt-7 text-[13px] leading-relaxed text-ink-3">
        The short answers are on{" "}
        <Link href="/faq" className="text-ink-2 underline decoration-line-strong underline-offset-4 hover:text-ink">
          the questions page
        </Link>
        . The source, the data contract and the tests are on{" "}
        <a
          href="https://github.com/moayaan1911/atr"
          target="_blank"
          rel="noopener noreferrer"
          className="text-ink-2 underline decoration-line-strong underline-offset-4 hover:text-ink"
        >
          GitHub
        </a>
        .
      </p>

      <JsonLd data={graph} />
    </main>
  );
}
